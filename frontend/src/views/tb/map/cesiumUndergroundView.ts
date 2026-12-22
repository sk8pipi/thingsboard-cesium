import {
  ArcType,
  BoundingSphere,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Color,
  CustomDataSource,
  HeadingPitchRange,
  Math as CesiumMath,
  Matrix4,
  PerspectiveFrustum,
  Rectangle,
  VerticalOrigin,
  type Cesium3DTileset,
  type Viewer,
} from 'cesium';
import type { UndergroundWell } from './mapTemplateConfig';

function snapshotSurface(viewer: Viewer) {
  const { camera, scene } = viewer;
  const translucency = scene.globe.translucency;
  return {
    destination: Cartesian3.clone(camera.positionWC),
    orientation: { direction: Cartesian3.clone(camera.directionWC), up: Cartesian3.clone(camera.upWC) },
    endTransform: Matrix4.clone(camera.transform),
    enabled: translucency.enabled,
    rectangle: Rectangle.clone(translucency.rectangle),
    front: translucency.frontFaceAlpha,
    back: translucency.backFaceAlpha,
    depthTest: scene.globe.depthTestAgainstTerrain,
    collisions: scene.screenSpaceCameraController.enableCollisionDetection,
  };
}

/** Owns only the temporary globe settings, camera and schematic entities of one underground session. */
export class CesiumUndergroundView {
  private surface?: ReturnType<typeof snapshotSurface>;
  private wells = new CustomDataSource('underground-wells');
  private boreAxes = new CustomDataSource('oilfield-bore-axes');
  private boreAxesTilesets: readonly Cesium3DTileset[] = [];
  private wellKey = '';
  private wellBounds: BoundingSphere[] = [];
  private focusKey = '';
  private bounds?: BoundingSphere;

  constructor(private viewer: Viewer) {
    void viewer.dataSources.add(this.wells);
    void viewer.dataSources.add(this.boreAxes);
  }

  updateOilfieldAxes(tilesets: readonly Cesium3DTileset[], picking: boolean) {
    this.boreAxes.show = tilesets.length > 0 && !picking;
    if (
      tilesets.length === this.boreAxesTilesets.length &&
      tilesets.every((item, i) => item === this.boreAxesTilesets[i])
    )
      return;
    this.boreAxesTilesets = tilesets;
    this.boreAxes.entities.removeAll();

    for (const tileset of tilesets) {
      const axes = tileset.extras?.oilfieldBoreAxes;
      if (!Array.isArray(axes)) continue;
      for (const axis of axes) {
        const well = axis?.well;
        const packed = axis?.positions;
        if (typeof well !== 'string' || !/^(INJ|PROD)-\d+$/.test(well)) continue;
        if (!Array.isArray(packed) || packed.length < 6 || packed.length % 3 || !packed.every(Number.isFinite))
          continue;
        const positions = Cartesian3.unpackArray(packed).map((position) =>
          Matrix4.multiplyByPoint(tileset.modelMatrix, position, position),
        );
        const production = well.startsWith('PROD-');
        this.boreAxes.entities.add({
          name: `${well} 井轨迹`,
          polyline: {
            positions,
            arcType: ArcType.NONE,
            width: production ? 8 : 5,
            material: Color.fromCssColorString(production ? '#ffeb3b' : '#88d5ef').withAlpha(0.92),
          },
        });
      }
    }
  }

  private renderWells(wells: UndergroundWell[]) {
    const key = JSON.stringify(wells);
    if (key === this.wellKey) return;
    this.wellKey = key;
    this.wells.entities.removeAll();
    this.wellBounds = wells.map((well) => {
      const atDepth = (depth: number) => Cartesian3.fromDegrees(well.longitude, well.latitude, well.height - depth);
      const top = atDepth(0);
      const bottom = atDepth(well.depth);
      this.wells.entities.add({
        name: well.name,
        position: atDepth(well.depth / 2),
        cylinder: {
          length: well.depth,
          topRadius: Math.max(0.3, well.depth / 230),
          bottomRadius: Math.max(0.3, well.depth / 230),
          material: Color.fromCssColorString('#45c5d5'),
          slices: 16,
        },
      });
      for (const [position, text] of [
        [top, well.name],
        [bottom, `井深 ${well.depth} m`],
      ] as const) {
        this.wells.entities.add({
          position,
          point: { pixelSize: 7, color: Color.fromCssColorString('#99e3eb') },
          label: {
            text,
            font: '13px sans-serif',
            showBackground: true,
            backgroundColor: Color.fromCssColorString('#142d3de6'),
            verticalOrigin: VerticalOrigin.BOTTOM,
            pixelOffset: new Cartesian2(0, -8),
          },
        });
      }
      return BoundingSphere.fromPoints([top, bottom]);
    });
  }

  update(
    active: boolean,
    opacity: number,
    wells: UndergroundWell[],
    undergroundBounds: BoundingSphere[],
    scope: string,
    surfacePointBounds?: BoundingSphere,
  ) {
    const { scene, camera } = this.viewer;
    if (active && !this.surface) {
      camera.cancelFlight();
      this.surface = snapshotSurface(this.viewer);
    }
    if (!this.surface) return;
    this.renderWells(active ? wells : []);
    const belowGroundBounds = [...this.wellBounds, ...undergroundBounds];
    const translucent = scene.globe.translucency;
    if (!active || !belowGroundBounds.length) {
      const saved = this.surface;
      translucent.enabled = saved.enabled;
      translucent.rectangle = saved.rectangle;
      translucent.frontFaceAlpha = saved.front;
      translucent.backFaceAlpha = saved.back;
      scene.globe.depthTestAgainstTerrain = saved.depthTest;
      scene.screenSpaceCameraController.enableCollisionDetection = saved.collisions;
      if (!active || !surfacePointBounds) {
        if (this.bounds || !active) {
          camera.cancelFlight();
          camera.setView({
            destination: saved.destination,
            orientation: saved.orientation,
            endTransform: saved.endTransform,
          });
        }
        this.bounds = undefined;
        this.focusKey = '';
        if (!active) this.surface = undefined;
        scene.requestRender();
        return;
      }
    } else {
      const bounds = BoundingSphere.fromBoundingSpheres(belowGroundBounds);
      const cartographic = Cartographic.fromCartesian(bounds.center);
      const windowBounds = new BoundingSphere(
        bounds.center,
        Math.max(150, bounds.radius * 4, Math.abs(cartographic?.height ?? 0) * 4),
      );
      translucent.rectangle = Rectangle.fromBoundingSphere(windowBounds, scene.globe.ellipsoid);
      translucent.frontFaceAlpha = opacity;
      translucent.backFaceAlpha = opacity;
      translucent.enabled = true;
      scene.globe.depthTestAgainstTerrain = false;
      scene.screenSpaceCameraController.enableCollisionDetection = false;
    }
    this.bounds = BoundingSphere.fromBoundingSpheres(
      surfacePointBounds ? [...belowGroundBounds, surfacePointBounds] : belowGroundBounds,
    );
    if (scope !== this.focusKey) {
      this.focusKey = scope;
      this.focus();
    }
    scene.requestRender();
  }

  focus() {
    if (!this.bounds) return;
    const camera = this.viewer.camera;
    const frustum = camera.frustum;
    let range = Math.max(50, this.bounds.radius * 3.2);
    if (frustum instanceof PerspectiveFrustum && frustum.fovy && frustum.aspectRatio) {
      const verticalHalfFov = frustum.fovy / 2;
      const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * frustum.aspectRatio);
      const halfFov = Math.min(verticalHalfFov, horizontalHalfFov);
      range = Math.max(range, (this.bounds.radius * 1.1) / Math.sin(halfFov));
    }
    camera.cancelFlight();
    camera.viewBoundingSphere(this.bounds, new HeadingPitchRange(0, CesiumMath.toRadians(-25), range));
    camera.lookAtTransform(Matrix4.IDENTITY);
  }
}
