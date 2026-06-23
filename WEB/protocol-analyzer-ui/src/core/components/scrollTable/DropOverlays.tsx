import { DropPreview, DropIndicator } from "./types.js";

export function DropOverlays({
  dropPreview,
  dropIndicator,
}: {
  dropPreview: DropPreview;
  dropIndicator: DropIndicator;
}) {
  return (
    <>
      {dropPreview && (
        <div
          className="column-drop-preview"
          style={{
            left: `${dropPreview.left}px`,
            width: `${dropPreview.width}px`,
          }}
        />
      )}
      {dropIndicator && (
        <div
          className="column-drop-indicator"
          style={{
            left: `${dropIndicator.left}px`,
          }}
        />
      )}
    </>
  );
}
