// Photo page: lay the photos out in rows, each row stretched to the full width.
// Every photo in a row gets the same height and a width that matches its own shape,
// so horizontal and vertical photos sit side by side and none is cropped.

const grid = document.querySelector(".justified");
const photos = [...grid.children];
const GAP = 10;   // must match --gap in style.css

// shape of each photo = width / height, read from the thumbnail's width and height attributes
const shapes = photos.map((li) => {
  const img = li.querySelector("img");
  return img.getAttribute("width") / img.getAttribute("height");
});

function layout() {
  const width = grid.clientWidth;
  if (!width) return;

  // aim for taller rows on big screens, shorter on phones
  const target = width < 620 ? 190 : width < 1000 ? 260 : 330;

  const rows = [];
  let row = [];
  let shapeSum = 0;

  photos.forEach((li, i) => {
    row.push(i);
    shapeSum += shapes[i];
    const height = (width - GAP * (row.length - 1)) / shapeSum;   // height that makes this row exactly fill the width
    if (height <= target) {
      rows.push({ items: row, height });
      row = [];
      shapeSum = 0;
    }
  });

  // the last row is usually short; keep it at the target height instead of stretching it
  if (row.length) {
    const fullHeight = (width - GAP * (row.length - 1)) / shapeSum;
    rows.push({ items: row, height: Math.min(target, fullHeight) });
  }

  rows.forEach(({ items, height }) => {
    items.forEach((i) => {
      photos[i].style.height = height + "px";
      photos[i].style.width = Math.floor(shapes[i] * height * 100) / 100 + "px";   // rounded down so a row never wraps by a hair
    });
  });
}

layout();
new ResizeObserver(layout).observe(grid);
