import React from 'react';

type Props = {
  media: React.ReactNode;
  thumbnails?: React.ReactNode;
  /** Semantic groups in reading order, with purchase actions last. */
  groups: React.ReactNode[];
  /** The selected media's width / height; independent of the information column. */
  mediaAspectRatio?: number;
  constrainMedia?: boolean;
  stickyMedia?: boolean;
  gap?: number;
  columnGap?: number;
  columns?: string;
  /** @deprecated Retained for source compatibility; no measured gallery height. */
  mediaHeight?: number;
  /** @deprecated Information gaps are fixed, never expanded to match media. */
  maxGap?: number;
  /** @deprecated Desktop layout follows Dawn's 750px viewport breakpoint. */
  breakpoint?: number;
  /** @deprecated No local viewport budget or bottom-clearance calculation. */
  bottomClearance?: number;
};

// Independent React implementation of Dawn's layout behavior, not vendored theme code.
// Reference: https://github.com/Shopify/dawn/blob/main/assets/section-main-product.css
// Media follows its aspect ratio and Dawn's optional viewport cap; the cap is NOT
// a guarantee that navigation + gallery + thumbnails + purchase actions fit one screen.
const styles = `
[data-layout="product-detail"] {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--product-column-gap);
  align-items: start;
}
[data-layout="product-detail"] > [data-product-gallery],
[data-layout="product-detail"] > [data-product-info] { min-width: 0; }
[data-product-gallery] > [data-product-media] {
  position: relative;
  width: 100%;
  aspect-ratio: var(--product-media-ratio);
  container-type: size;
  overflow: hidden;
}
/* The primary product image is an uncropped reading surface. Scope this rule
   to the main-media slot, including DisplayImage's inline cover defaults; list
   cards and thumbnails keep their own fit. Container units refer to the media
   frame, so an auto-height link/picture wrapper cannot collapse the image. The
   image stays in normal flow; no image-size measurement is needed. */
[data-layout="product-detail"] > [data-product-gallery] > [data-product-media] img {
  position: static !important;
  width: 100cqw !important;
  height: 100cqh !important;
  display: block !important;
  max-width: 100% !important;
  max-height: 100% !important;
  margin: 0 !important;
  padding: 0 !important;
  object-fit: contain !important;
  object-position: center !important;
}
[data-product-gallery][data-constrain-media="true"] > [data-product-media] {
  max-height: max(300px, calc(100vh - 400px));
}
[data-product-gallery] > [data-product-thumbnails] {
  margin-top: var(--product-gap);
  overflow-x: auto;
}
[data-layout="product-detail"] > [data-product-info] {
  display: flex;
  flex-direction: column;
  gap: var(--product-gap);
}
[data-product-info] > div { display: flow-root; min-width: 0; }
@media (min-width: 750px) {
  [data-layout="product-detail"] { grid-template-columns: var(--product-columns); }
  [data-product-gallery][data-sticky-media="true"] {
    position: sticky;
    top: var(--layout-nav-height, 3rem);
  }
  [data-product-gallery][data-constrain-media="true"] > [data-product-media] {
    max-height: max(500px, calc(100vh - 170px));
  }
}
`;

/** Geometry only. No DOM measurement, gap distribution or height-dependent columns. */
export function ProductDetailLayout({ media, thumbnails, groups, mediaAspectRatio = 1,
  constrainMedia = true, stickyMedia = true, gap = 24, columnGap = 48,
  columns = 'minmax(0, 1fr) minmax(0, 1fr)' }: Props) {
  return <div data-layout="product-detail" style={{
    '--product-media-ratio': mediaAspectRatio,
    '--product-gap': `${gap}px`,
    '--product-column-gap': `${columnGap}px`,
    '--product-columns': columns,
  } as React.CSSProperties}>
    <style>{styles}</style>
    <div data-product-gallery data-constrain-media={constrainMedia} data-sticky-media={stickyMedia}>
      <div data-product-media>{media}</div>
      {thumbnails && <div data-product-thumbnails>{thumbnails}</div>}
    </div>
    <div data-product-info>
      {groups.map((group, index) => <div key={index}>{group}</div>)}
    </div>
  </div>;
}
