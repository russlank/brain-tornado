import type { Point, Rect, Size } from '../geometry/index.ts';
import type { TreeLayout } from '../layout/index.ts';
import { fitCamera, toScreen, toWorld, type Camera } from '../view/index.ts';
import type { Scene } from './scene.ts';
import { BRANCH_COLORS } from './style.ts';
import { createSvg, setAttributes } from './svg.ts';

const PADDING = 8;
/** On a smaller diagram the map would cover too much of it. */
const MIN_VIEW: Size = { width: 480, height: 320 };

/**
 * A small picture of the whole diagram with a frame around the part that is shown. It appears only
 * when some of the diagram is out of view. All ideas of one color are a single path, and the frame
 * is an element of its own, so panning neither changes nor repaints the picture.
 */
export class OverviewMap {
  readonly element = document.createElement('div');
  readonly #picture = createSvg('g');
  readonly #paths: readonly SVGPathElement[];
  readonly #frame = document.createElement('div');
  #scene: Scene | undefined;
  #pictureIsStale = false;
  /** How world coordinates are shown on the map. */
  #camera: Camera = { x: 0, y: 0, scale: 1 };

  constructor(container: Element) {
    this.element.className = 'bt-map';
    this.element.setAttribute('aria-hidden', 'true');
    this.#frame.className = 'bt-map-frame';
    this.#paths = Array.from({ length: BRANCH_COLORS + 1 }, (_, branch) =>
      createSvg('path', { class: branch < BRANCH_COLORS ? `bt-branch-${branch}` : 'bt-root' }),
    );
    const svg = createSvg('svg');
    this.#picture.append(...this.#paths);
    svg.append(this.#picture);
    this.element.append(svg, this.#frame);
    this.element.hidden = true;
    container.append(this.element);
  }

  setScene(scene: Scene): void {
    this.#scene = scene;
    this.#pictureIsStale = true;
  }

  /** Follows the camera of the diagram, whose element has the given size. */
  update(camera: Camera, view: Size): void {
    if (!this.#scene) return;
    const { bounds } = this.#scene.layout;
    const topLeft = toWorld(camera, { x: 0, y: 0 });
    const bottomRight = toWorld(camera, { x: view.width, y: view.height });
    const isAllShown =
      bounds.x >= topLeft.x &&
      bounds.y >= topLeft.y &&
      bounds.x + bounds.width <= bottomRight.x &&
      bounds.y + bounds.height <= bottomRight.y;
    const isTooSmall = view.width < MIN_VIEW.width || view.height < MIN_VIEW.height;
    this.element.hidden = isAllShown || isTooSmall;
    if (this.element.hidden) return;
    if (this.#pictureIsStale) this.#draw(this.#scene);

    const start = toScreen(this.#camera, topLeft);
    const end = toScreen(this.#camera, bottomRight);
    const { style } = this.#frame;
    style.transform = `translate(${start.x}px, ${start.y}px)`;
    style.width = `${end.x - start.x}px`;
    style.height = `${end.y - start.y}px`;
  }

  /** The place in the diagram that a point on the map stands for. */
  toWorld(point: Point): Point {
    return toWorld(this.#camera, point);
  }

  remove(): void {
    this.element.remove();
  }

  #draw({ layout, places }: Scene): void {
    this.#pictureIsStale = false;
    const { clientWidth: width, clientHeight: height } = this.element;
    this.#camera = fitCamera(layout.bounds, { width, height }, PADDING);
    const { x, y, scale } = this.#camera;
    setAttributes(this.#picture, { transform: `translate(${x} ${y}) scale(${scale})` });
    const outlines = outlinesByColor(layout, places);
    this.#paths.forEach((path, i) => setAttributes(path, { d: outlines[i]?.join('') ?? '' }));
  }
}

/** The boxes of each main branch, and those of the root at the end. */
function outlinesByColor(layout: TreeLayout, places: Scene['places']): string[][] {
  const outlines = Array.from({ length: BRANCH_COLORS + 1 }, (): string[] => []);
  for (const [id, box] of layout.boxes) {
    outlines[places.get(id)?.branch ?? BRANCH_COLORS]?.push(outline(box));
  }
  return outlines;
}

function outline({ x, y, width, height }: Rect): string {
  return `M${x} ${y}h${width}v${height}h${-width}z`;
}
