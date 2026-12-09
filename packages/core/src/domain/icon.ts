/** An icon ready for plugins: its full name ("mdi:home"), its SVG body, its viewBox and the full SVG. */
export type Icon = {
  name: string;
  body: string;
  width: number;
  height: number;
  /** viewBox min-x, 0 when omitted */
  left?: number;
  /** viewBox min-y, 0 when omitted */
  top?: number;
  svg: string;
};
