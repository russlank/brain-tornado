# Performance

`npm run measure` measures the editor in Chromium, Firefox and WebKit and takes less than a minute.
Nothing else should run meanwhile. It is not part of the tests, because times depend on the machine.

Each value is the median of 15 repetitions in milliseconds, from the action until the browser has
shown the result. **This includes the wait for the next frame, so about 16 ms is the best possible
value** on a screen with 60 frames per second.

Measured on 30 December 2026 with an Intel Core i7-13700H, Linux in WSL 2 on Windows, and the headless
browsers of Playwright 1.65.2, which draw without a graphics card:

| Browser      | Ideas shown              | First display | Edit a title | Collapse or expand | Pan | Drag |
| ------------ | ------------------------ | ------------- | ------------ | ------------------ | --- | ---- |
| Chromium 159 | 100                      | 16            | 16           | 17                 | 17  | 14   |
|              | 500                      | 29            | 17           | 17                 | 17  | 15   |
|              | 1,000                    | 53            | 17           | 19                 | 17  | 15   |
|              | 500, each in a new level | 34            | 16           | 10                 | 17  | 14   |
| Firefox 159  | 100                      | 16            | 16           | 16                 | 17  | 14   |
|              | 500                      | 39            | 16           | 22                 | 16  | 14   |
|              | 1,000                    | 74            | 17           | 31                 | 17  | 15   |
|              | 500, each in a new level | 47            | 16           | 21                 | 17  | 14   |
| WebKit 27.2  | 100                      | 16            | 16           | 16                 | 16  | 15   |
|              | 500                      | 47            | 20           | 22                 | 20  | 14   |
|              | 1,000                    | 88            | 31           | 52                 | 43  | 15   |
|              | 500, each in a new level | 56            | 31           | 24                 | 24  | 15   |

In the first three trees every idea has four children. "Drag" is measured from the time stamp of the
pointer event to the updated preview.

- Up to 1,000 visible ideas, edits, panning and dragging finish within one frame in Chromium and
  Firefox. WebKit needs up to three frames.
- The small map costs little. With 1,000 ideas, zoomed in so that the map is shown, a pan took 17 ms with
  and without it in Chromium and Firefox, and 19 instead of 16 ms in WebKit. An edit took the same time with
  and without it, give or take 1 ms.
- Only the first display and large collapses grow noticeably with the number of ideas. Each redraw
  computes the whole layout, for the reasons in
  [Design decisions](decisions.md#redraw-everything-touch-only-what-differs).
- More than 1,000 visible ideas were not measured in this way.
- Real devices, touch screens and Safari on a Mac were not measured.
