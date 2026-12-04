declare module "react-native-svg" {
  import type { ComponentType } from "react";

  export type SvgProps = {
    width?: number | string;
    height?: number | string;
    color?: string;
    style?: unknown;
  };

  export const SvgXml: ComponentType<SvgProps & { xml: string | null }>;
}
