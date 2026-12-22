// Brand marks served from the app's own files, so they never depend on a file loading from another address.
import type { ImgHTMLAttributes } from "react";

/** The round Amazon Pay logo (public/brands/amazon-pay.png); it already carries its own dark circle. */
export function AmazonMark(props: ImgHTMLAttributes<HTMLImageElement>) {
  return (
    <img
      src="/brands/amazon-pay.png"
      alt="Amazon Pay logo"
      width={176}
      height={176}
      decoding="async"
      {...props}
    />
  );
}
