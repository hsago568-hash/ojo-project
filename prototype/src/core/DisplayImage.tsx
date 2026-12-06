import React from 'react';

/** Display previews only. The parent owns size, shape and overflow clipping. */
export function DisplayImage({ style, ...props }: React.ImgHTMLAttributes<HTMLImageElement>) {
  return (
    <img {...props} style={{
      ...style,
      position: 'absolute', inset: 0,
      width: '100%', height: '100%',
      maxWidth: 'none', maxHeight: 'none',
      margin: 0, padding: 0, objectFit: 'cover',
    }} />
  );
}
