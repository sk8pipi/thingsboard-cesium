import {
  BoundingSphere,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Color,
  CustomDataSource,
  HeadingPitchRange,
  Math as CesiumMath,
  Matrix4,
  Rectangle,
  VerticalOrigin,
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
  private wellKey = '';
  private wellBounds: BoundingSphere[] = [];
  private focusKey = '';
  private bounds?: BoundingSphere;

  constructor(private viewer: Viewer) {
    void viewer.dataSources.add(this.wells);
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

  update(active: boolean, opacity: number, wells: UndergroundWell[], tilesetBounds: BoundingSphere[], scope: string) {
    const { scene, camera } = this.viewer;
    if (active && !this.surface) {
      camera.cancelFlight();
      this.surface = snapshotSurface(this.viewer);
    }
    if (!this.surface) return;
    this.renderWells(active ? wells : []);
    const allBounds = [...this.wellBounds, ...tilesetBounds];
    if (!active || !allBounds.length) {
      const saved = this.surface;
      const translucent = scene.globe.translucency;
      translucent.enabled = saved.enabled;
      translucent.rectangle = saved.rectangle;
      translucent.frontFaceAlpha = saved.front;
      translucent.backFaceAlpha = saved.back;
      scene.globe.depthTestAgainstTerrain = saved.depthTest;
      scene.screenSpaceCameraController.enableCollisionDetection = saved.collisions;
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
    this.bounds = BoundingSphere.fromBoundingSpheres(allBounds);
    const cartographic = Cartographic.fromCartesian(this.bounds.center);
    const windowBounds = new BoundingSphere(
      this.bounds.center,
      Math.max(150, this.bounds.radius * 4, Math.abs(cartographic?.height ?? 0) * 4),
    );
    const translucent = scene.globe.translucency;
    translucent.rectangle = Rectangle.fromBoundingSphere(windowBounds, scene.globe.ellipsoid);
    translucent.frontFaceAlpha = opacity;
    translucent.backFaceAlpha = opacity;
    translucent.enabled = true;
    scene.globe.depthTestAgainstTerrain = false;
    scene.screenSpaceCameraController.enableCollisionDetection = false;
    if (scope !== this.focusKey) {
      this.focusKey = scope;
      this.focus();
    }
    scene.requestRender();
  }

  focus() {
    if (!this.bounds) return;
    const camera = this.viewer.camera;
    camera.cancelFlight();
    camera.viewBoundingSphere(
      this.bounds,
      new HeadingPitchRange(0, CesiumMath.toRadians(-25), Math.max(50, this.bounds.radius * 3.2)),
    );
    camera.lookAtTransform(Matrix4.IDENTITY);
  }
}
