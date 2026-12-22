"""Prepare the existing tenant for the three-oilfield demo through its business APIs."""

import argparse
import copy
import getpass
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from uuid import UUID

HERE = Path(__file__).resolve().parent
TEMPLATE_KEY = "__mapWidgetEditor"
STAMP = "oilfieldDemoClone"
NIL = "00000000-0000-0000-0000-000000000000"
TB_NULL_ENTITY = "13814000-1dd2-11b2-8080-808080808080"


class ProvisionError(Exception):
    pass


def require(condition, message):
    if not condition:
        raise ProvisionError(message)


class Api:
    def __init__(self, base):
        parsed = urlsplit(base)
        require(parsed.scheme in ("http", "https") and parsed.hostname and not parsed.username
                and not parsed.password and not parsed.query and not parsed.fragment,
                "ThingsBoard 地址必须是有效的 HTTP(S) 地址。")
        require(parsed.scheme == "https" or parsed.hostname in ("localhost", "127.0.0.1", "::1"),
                "非本机 ThingsBoard 地址须使用 HTTPS。")
        self.base = base.rstrip("/")
        self.headers = {"Content-Type": "application/json"}

    def call(self, path, *, query=None, method="GET", body=None, missing=False):
        url = self.base + "/api" + path
        if query:
            url += "?" + urlencode(query)
        try:
            with urlopen(Request(url, data=json.dumps(body).encode() if body is not None else None,
                                 method=method, headers=self.headers), timeout=40) as response:
                raw = response.read()
                return json.loads(raw) if raw else None
        except HTTPError as exc:
            if missing and exc.code == 404:
                return None
            raise ProvisionError(f"{method} {path} 返回 HTTP {exc.code}") from None
        except (URLError, TimeoutError) as exc:
            raise ProvisionError(f"{method} {path} 连接失败（{type(exc).__name__}）") from None

    def pages(self, path, **filters):
        page = 0
        while True:
            result = self.call(path, query={"pageSize": 100, "page": page, **filters})
            yield from result["data"]
            if not result["hasNext"]:
                return
            page += 1


def entity_id(record, key="id"):
    value = (record.get(key) or {}).get("id")
    return NIL if value in (None, TB_NULL_ENTITY) else value


def relations(api, direction, kind, ident):
    return api.call("/relations", query={direction + "Id": ident, direction + "Type": kind,
                                        "relationTypeGroup": "COMMON"})


def contains(edge):
    return edge["type"] == "Contains" and edge.get("typeGroup", "COMMON") == "COMMON"


def endpoint(edge, end):
    return edge[end]["entityType"], edge[end]["id"]


def clone_name(name, field, *, asset):
    renamed = re.sub(r"(?<!\d)01(?!\d)", field, name)
    if renamed != name:
        return renamed
    require(asset, f"设备清单中无法映射原设备名 {name}")
    return f"{field}号油田 · {name}"


def discover(api, tenant_id, catalog, root_ids):
    devices = {device["name"]: device for device in catalog["devices"] if str(device["field"]) in ("01", "1")}
    require(len(devices) == 19, "原油田清单应包含 19 台设备。")
    original = {}
    for name in devices:
        record = api.call("/tenant/devices", query={"deviceName": name}, missing=True)
        require(record and entity_id(record, "tenantId") == tenant_id, f"目标租户中缺少原设备 {name}")
        original[entity_id(record)] = record
    gateway = api.call("/tenant/devices", query={"deviceName": catalog["gateway"]}, missing=True)
    require(gateway and entity_id(gateway, "tenantId") == tenant_id
            and gateway.get("additionalInfo", {}).get("gateway") is True, "无法确认目标租户的原油田网关。")

    assets = {}
    queue = [("DEVICE", ident) for ident in original]
    parents = {}
    while queue:
        kind, ident = queue.pop()
        if (kind, ident) in parents:
            continue
        parents[kind, ident] = [edge for edge in relations(api, "to", kind, ident)
                                if contains(edge) and endpoint(edge, "from")[0] == "ASSET"]
        for edge in parents[kind, ident]:
            parent = endpoint(edge, "from")[1]
            if parent not in assets:
                assets[parent] = api.call("/asset/" + parent)
                queue.append(("ASSET", parent))

    if not root_ids:
        print("原油田设备的上级资产（首次执行请选择需要复制的根，可选多个）")
        for ident, asset in assets.items():
            upstream = [assets[endpoint(edge, "from")[1]]["name"] for edge in parents["ASSET", ident]]
            print(f"  {ident}  {asset['name']}  上级 {', '.join(upstream) or '无'}")
        return

    require(all(root in assets for root in root_ids), "指定根必须是原油田 19 台设备的上级资产。")
    selected = {}
    traversed = set()
    edges = {}

    def walk(ident, stack):
        require(ident not in stack, "原资产层级存在循环 Contains 关系。")
        if ident in traversed:
            return
        traversed.add(ident)
        selected["ASSET", ident] = assets.get(ident) or api.call("/asset/" + ident)
        for edge in relations(api, "from", "ASSET", ident):
            if not contains(edge):
                continue
            child_kind, child = endpoint(edge, "to")
            if child_kind == "ASSET":
                walk(child, stack | {ident})
            else:
                require(child_kind == "DEVICE" and child in original, "所选资产根包含油田清单外的设备或实体，请缩小资产根范围。")
                selected["DEVICE", child] = original[child]
            edges[endpoint(edge, "from"), endpoint(edge, "to")] = edge

    for root in root_ids:
        walk(root, set())
    require({ident for kind, ident in selected if kind == "DEVICE"} == set(original),
            "所选资产根必须覆盖第一油田的全部 19 台设备。")
    for kind, ident in selected:
        incoming = parents.get((kind, ident))
        if incoming is None:
            incoming = [edge for edge in relations(api, "to", kind, ident)
                        if contains(edge) and endpoint(edge, "from")[0] == "ASSET"]
        for edge in incoming:
            source = endpoint(edge, "from")
            if source not in selected:
                require(kind == "ASSET" and ident in root_ids, "所选子树有外部父关系，需重新确认复制范围。")
                edges[source, (kind, ident)] = edge
    return selected, edges


def planned_clones(api, tenant_id, selected, edges, catalog):
    plan = []
    expected_names = {item["name"] for item in catalog["devices"]}
    monitor = api.call("/deviceProfile/monitor-status")
    require(monitor["state"] == "READY", "目标租户的系统监控设备配置不可用。")
    monitor_id = monitor["deviceProfileId"]
    if isinstance(monitor_id, dict):
        monitor_id = monitor_id["id"]
    for field in ("02", "03"):
        names = set()
        for (kind, ident), original in selected.items():
            asset = kind == "ASSET"
            base = "asset" if asset else "device"
            name = clone_name(original["name"], field, asset=asset)
            require((kind, name) not in names, f"生成了重复名称 {name}")
            names.add((kind, name))
            profile_key = base + "ProfileId"
            profile = original.get(profile_key)
            customer = entity_id(original, "customerId")
            if not asset:
                require(name in expected_names, f"新增设备不在模拟清单中 {name}")
                if name.endswith(" · 井场视频监控"):
                    profile = {"entityType": "DEVICE_PROFILE", "id": monitor_id}
            stamp = {"sourceId": ident, "field": field}
            payload = {"name": name, profile_key: profile, "additionalInfo": {STAMP: stamp}}
            if original.get("label"):
                payload["label"] = clone_name(original["label"], field, asset=True)
            existing = api.call(f"/tenant/{base}s", query={base + "Name": name}, missing=True)
            if existing:
                require((existing.get("additionalInfo") or {}).get(STAMP) == stamp
                        and entity_id(existing, "tenantId") == tenant_id
                        and existing.get(profile_key) == profile
                        and entity_id(existing, "customerId") in (NIL, customer),
                        f"同名实体冲突，未覆盖 {name}")
            plan.append((field, (kind, ident), base, payload, customer, existing))

    # Preflight already-created entities too. A retry must not attach a clone to
    # an unexpected asset or silently accept a moved device.
    existing_ids = {(field, key): entity_id(existing) for field, key, _, _, _, existing in plan if existing}
    for field, key, _, body, _, existing in plan:
        if not existing:
            continue
        allowed = {existing_ids.get((field, source), source[1] if source not in selected else NIL)
                   for source, target in edges if target == key}
        actual = {endpoint(edge, "from")[1]
                  for edge in relations(api, "to", key[0], entity_id(existing))
                  if contains(edge) and endpoint(edge, "from")[0] == "ASSET"}
        require(actual <= allowed, f"已存在意外资产归属 {body['name']}")
    return plan


def apply_clones(api, plan, edges, selected):
    identifiers = {}
    for field, key, base, body, customer, existing in plan:
        record = existing or api.call("/" + base, method="POST", body=body)
        ident = entity_id(record)
        require(ident != NIL, f"保存失败 {body['name']}")
        if customer != NIL and entity_id(record, "customerId") == NIL:
            api.call(f"/customer/{customer}/{base}/{ident}", method="POST")
        identifiers[field, key] = ident
        print(f"{'保留' if existing else '创建'} {body['name']}", flush=True)
    for field in ("02", "03"):
        existing_by_target = {}
        for (source, target), edge in edges.items():
            from_id = identifiers[field, source] if source in selected else source[1]
            to_id = identifiers[field, target]
            if target not in existing_by_target:
                existing_by_target[target] = {
                    endpoint(item, "from") for item in relations(api, "to", target[0], to_id) if contains(item)
                }
            if (source[0], from_id) in existing_by_target[target]:
                continue
            body = {"type": edge["type"], "typeGroup": edge.get("typeGroup", "COMMON"),
                    "additionalInfo": edge.get("additionalInfo"),
                    "from": {"entityType": source[0], "id": from_id},
                    "to": {"entityType": target[0], "id": to_id}}
            api.call("/relation", method="POST", body=body)


def append_models(dashboard, expansion):
    result = copy.deepcopy(dashboard)
    template = result["configuration"][TEMPLATE_KEY]
    scene = template["scene"]
    models = scene["models"]
    require(scene.get("globeOnly") is False
            and {"oilfield-demo-surface", "oilfield-demo-underground"} <= {item["id"] for item in models},
            "目标大屏缺少原油田的地上或地下模型。")
    original = {item["id"]: item for item in models}
    for model in expansion["resources"]["models"]:
        if model["id"] in original:
            current = original[model["id"]]
            require(all(current.get(key) == value for key, value in model.items()),
                    f"已有同 ID 的不同模型，未覆盖 {model['id']}")
        else:
            models.append(model)
    return result


def configuration_for_verification(dashboard):
    config = copy.deepcopy(dashboard["configuration"])
    # The dashboard service owns these fields when it increases the template revision.
    template = config[TEMPLATE_KEY]
    for key in ("version", "updatedTime"):
        template.pop(key, None)
    return config


def verify_hls(media_origin, response, expected_stream):
    from shutil import which

    path = response.get("url") or ""
    expected_path = f"/video-stream/live/{expected_stream}/hls.m3u8"
    require(response.get("sessionId") and response.get("protocol") == "hls"
            and path == expected_path,
            "预览未返回符合约定的同源 HLS 地址。")
    ffmpeg = which("ffmpeg")
    require(ffmpeg, "绑定前需要 FFmpeg 验证视频可解码。")
    try:
        process = subprocess.run([ffmpeg, "-nostdin", "-v", "error", "-xerror", "-i",
                                  media_origin.rstrip("/") + path, "-map", "0:v:0", "-frames:v", "1", "-f", "null", "-"],
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=40)
        require(process.returncode == 0, "HLS 预览无法解码，请检查实际媒体源。")
    except subprocess.TimeoutExpired:
        raise ProvisionError("HLS 预览在 40 秒内没有解码到画面。") from None


def bind_cameras(api, media_origin, plan):
    for field, _, _, body, _, record in plan:
        if not body["name"].endswith(" · 井场视频监控"):
            continue
        require(record, "请先完成资产和设备初始化。")
        base = "/video/devices/" + entity_id(record)
        stream = f"oilfield-{field}-camera-01"
        binding = api.call(base + "/video-management")["binding"]
        if binding:
            require(binding["streamApp"] == "live" and binding["streamId"] == stream
                    and binding["provider"] == "WVP_STREAM_PROXY" and binding["enabled"],
                    f"{body['name']} 已绑定到其他源或绑定被禁用，未覆盖。")
            print(f"保留已匹配绑定 {body['name']}")
            continue
        choices = [source for source in api.pages(base + "/sources", textSearch=stream)
                   if source["app"] == "live" and source["stream"] == stream]
        require(len(choices) == 1 and not choices[0]["occupied"], f"WVP 源缺失或被占用 {stream}")
        source = choices[0]
        identity = {key: source[key] for key in ("sourceId", "app", "stream")}
        preview = api.call(base + "/preview", method="POST", body=identity)
        try:
            verify_hls(media_origin, preview, stream)
            saved = api.call(base + "/video-management", method="PUT",
                             body={**identity, "expectedUpdatedTime": 0, "expectedBindingId": None})
            require(saved["streamApp"] == "live" and saved["streamId"] == stream, "保存的映射和计划不一致。")
        finally:
            if preview.get("sessionId"):
                api.call(base + "/preview/stop", method="POST", body={"sessionId": preview["sessionId"]})
        print(f"已解码并绑定 {body['name']} → {stream}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("plan", "apply", "bind"))
    parser.add_argument("--url", default="http://127.0.0.1:8080")
    parser.add_argument("--media-origin", default="https://localhost:5173",
                        help="实际提供同源 /video-stream 的大屏站点")
    parser.add_argument("--dashboard", default="油田", help="大屏 UUID 或精确标题")
    parser.add_argument("--source-root", type=UUID, action="append", default=[])
    args = parser.parse_args()
    api = Api(args.url)
    jwt = os.getenv("OILFIELD_TB_ADMIN_JWT")
    if not jwt:
        require(sys.stdin.isatty(), "请使用交互终端登录目标租户的管理员。")
        jwt = api.call("/auth/login", method="POST", body={
            "username": input("ThingsBoard 管理员账号 "),
            "password": getpass.getpass("ThingsBoard 管理员密码 "),
        })["token"]
    api.headers["X-Authorization"] = "Bearer " + jwt
    session = api.call("/auth/user")
    tenant = entity_id(session, "tenantId")
    require(session["authority"] == "TENANT_ADMIN" and tenant != NIL, "需要目标租户管理员登录。")
    catalog = json.loads((HERE / "catalog.json").read_text(encoding="utf-8"))
    selected_plan = discover(api, tenant, catalog, [str(root) for root in args.source_root])
    if not selected_plan:
        require(args.action == "plan", "请先通过 plan 确认原油田根资产。")
        return
    selected, edges = selected_plan
    plan = planned_clones(api, tenant, selected, edges, catalog)

    if args.action == "bind":
        bind_cameras(api, args.media_origin, plan)
        return

    try:
        dashboard_id = str(UUID(args.dashboard))
    except ValueError:
        matches = [item for item in api.pages("/tenant/dashboards", textSearch=args.dashboard)
                   if item["title"] == args.dashboard]
        require(len(matches) == 1, "按标题无法唯一确定大屏，请指定 UUID。")
        dashboard_id = entity_id(matches[0])
    dashboard = api.call("/dashboard/" + dashboard_id)
    require(entity_id(dashboard, "tenantId") == tenant, "目标大屏不属于当前租户。")
    expansion = json.loads((HERE / "../../frontend/public/oilfield-expansion.json").read_text(encoding="utf-8"))
    updated = append_models(dashboard, expansion)
    for field, _, base, payload, _, existing in plan:
        print(f"{field} {'复用' if existing else '新增'} {base} {payload['name']}")
    print(f"大屏 {dashboard['title']} 追加模型数 "
          f"{len(updated['configuration'][TEMPLATE_KEY]['scene']['models']) - len(dashboard['configuration'][TEMPLATE_KEY]['scene']['models'])}")
    if args.action == "apply":
        apply_clones(api, plan, edges, selected)
        latest = api.call("/dashboard/" + dashboard_id)
        require(latest == dashboard, "大屏在准备期间已变化，请重新执行并确认最新配置。")
        if updated != dashboard:
            api.call("/dashboard", method="POST", body=updated)
            saved = api.call("/dashboard/" + dashboard_id)
            require(configuration_for_verification(saved) == configuration_for_verification(updated),
                    "保存后大屏配置复核失败。")
        state = Path(os.environ["LOCALAPPDATA"]) / "ThingsBoardOilfieldDemo"
        state.mkdir(parents=True, exist_ok=True)
        temp_marker = state / "initialized.pending"
        temp_marker.write_text(json.dumps({"version": 1, "gateway": catalog["gateway"],
                                           "deviceCount": len(catalog["devices"])}), encoding="utf-8")
        temp_marker.replace(state / "initialized.json")
        print("已复核大屏配置，原设备位置和仪表盘数据保留。")


if __name__ == "__main__":
    try:
        main()
    except (ProvisionError, KeyError, ValueError, OSError) as error:
        message = str(error) if isinstance(error, ProvisionError) else type(error).__name__
        print(f"初始化停止，已保存的项目可在修正问题后重试。{message}", file=sys.stderr)
        sys.exit(1)
