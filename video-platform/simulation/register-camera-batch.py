"""Local batch maintenance. Credentials are injected by Docker; never emitted or persisted."""
import argparse
import hashlib
import json
import os
import sys
from urllib.parse import urlencode
from urllib.request import Request, urlopen


class BatchError(Exception):
    pass


def source_spec(number):
    return stream_spec(f'virtual-oilwell-cam-{number:03}')


def stream_spec(stream):
    return dict(type='default', app='live', stream=stream,
                srcUrl=f'rtsp://mediamtx:8554/{stream}', relatesMediaServerId='polaris',
                timeout=15, rtspType='0', enable=True, enableAudio=True,
                enableMp4=False, enableDisableNoneReader=False)


def assert_matching(actual, expected):
    if any(actual.get(key) != value for key, value in expected.items()):
        raise BatchError(f"{expected['stream']}: existing source conflicts; left unchanged")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['register', 'check', 'start'])
    parser.add_argument('--first', type=int, default=2)
    parser.add_argument('--last', type=int, default=20)
    parser.add_argument('--oilfield-expansion', action='store_true',
                        help='Only operate on the two dedicated oilfield demonstration sources.')
    args = parser.parse_args()
    if not args.oilfield_expansion and not 2 <= args.first <= args.last <= 20:
        raise BatchError('Only the approved source range 002-020 is allowed')
    base = 'http://polaris-nginx:8080'
    token = None

    def api(path, params=None, body=None):
        url = base + path + ('?' + urlencode(params) if params else '')
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['access-token'] = token
        try:
            request = Request(url, headers=headers, data=json.dumps(body).encode() if body is not None else None)
            with urlopen(request, timeout=40) as response:
                result = json.load(response)
        except Exception:
            raise BatchError(f'{path}: request failed (response and credentials suppressed)') from None
        if result.get('code') != 0:
            raise BatchError(f'{path}: WVP rejected request, code={result.get("code")}')
        return result.get('data')

    username, password = os.environ.get('VIDEO_WVP_USERNAME'), os.environ.get('VIDEO_WVP_PASSWORD')
    if not username or not password:
        raise BatchError('WVP application credentials were not injected')
    login = api('/api/user/login', {'username': username, 'password': hashlib.md5(password.encode()).hexdigest()})
    token = login.get('accessToken') if isinstance(login, dict) else None
    if not token:
        raise BatchError('WVP did not grant an access token')
    specs = (
        [stream_spec(f'oilfield-{field}-camera-01') for field in ('02', '03')] if args.oilfield_expansion else
        [source_spec(number) for number in range(args.first, args.last + 1)]
    )
    for expected in specs:
        identity = {key: expected[key] for key in ('app', 'stream')}
        current = api('/api/proxy/one', identity)
        created = False
        if current is None:
            if args.action != 'register':
                raise BatchError(f"{expected['stream']}: not registered")
            api('/api/proxy/add', body=expected)
            current = api('/api/proxy/one', identity)
            created = True
        if not isinstance(current, dict) or not current.get('id'):
            raise BatchError(f"{expected['stream']}: invalid source record")
        assert_matching(current, expected)
        if args.action == 'start':
            api('/api/proxy/start', {'id': current['id']})
        print(json.dumps({'stream': expected['stream'], 'id': current['id'],
                          'result': 'created' if created else args.action + '-ok'}), flush=True)


if __name__ == '__main__':
    try:
        main()
    except BatchError as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
    except Exception:
        print('Batch maintenance failed; sensitive diagnostics suppressed.', file=sys.stderr)
        sys.exit(1)
