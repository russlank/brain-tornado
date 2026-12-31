# Performance

`npm run measure` measures the editor in Chromium, Firefox and WebKit and takes about a minute.
Nothing else should run meanwhile. It is not part of the tests, because times depend on the machine.

Each value is the median of 15 repetitions in milliseconds, from the action until the browser has
shown the result. **This includes the wait for the next frame, so about 16 ms is the best possible
value** on a screen with 60 frames per second.

Measured on 31 December 2026 with an Intel Core i7-13700H, Linux in WSL 2 on Windows, and the headless
browsers of Playwright 1.65.2, which draw without a graphics card:

| Browser      | Ideas shown              | First display | Edit a title | Collapse or expand | Pan | Drag |
| ------------ | ------------------------ | ------------- | ------------ | ------------------ | --- | ---- |
| Chromium 159 | 100                      | 17            | 17           | 17                 | 17  | 12   |
|              | 500                      | 27            | 16           | 17                 | 17  | 12   |
|              | 1,000                    | 59            | 15           | 19                 | 17  | 14   |
|              | 500, with 250 references | 43            | 24           | 24                 | 23  | 13   |
|              | 500, each in a new level | 28            | 16           | 12                 | 17  | 15   |
| Firefox 159  | 100                      | 16            | 16           | 19                 | 17  | 12   |
|              | 500                      | 37            | 16           | 22                 | 17  | 14   |
|              | 1,000                    | 75            | 17           | 31                 | 17  | 16   |
|              | 500, with 250 references | 64            | 34           | 31                 | 17  | 15   |
|              | 500, each in a new level | 48            | 17           | 22                 | 17  | 13   |
| WebKit 27.2  | 100                      | 16            | 16           | 17                 | 16  | 14   |
|              | 500                      | 51            | 25           | 28                 | 28  | 15   |
|              | 1,000                    | 92            | 28           | 49                 | 40  | 14   |
|              | 500, with 250 references | 159           | 134          | 128                | 133 | 14   |
|              | 500, each in a new level | 56            | 28           | 36                 | 22  | 14   |

Every idea has four children, except in the last tree. The references have labels and lead across the whole tree. "Drag" is measured from the time stamp of the
pointer event to the updated preview.

- Up to 1,000 visible ideas without references, edits, panning and dragging finish within one frame in Chromium and
  Firefox. WebKit needs up to three frames.
- The small map costs little. With 1,000 ideas, zoomed in so that the map is shown, a pan took 17 ms with
  and without it in Chromium and Firefox, and 17 instead of 16 ms in WebKit. An edit took the same time with
  and without it, give or take 1 ms.
- Only the first display and large collapses grow noticeably with the number of ideas. Each redraw
  computes the whole layout, for the reasons in
  [Design decisions](decisions.md#redraw-everything-touch-only-what-differs).
- Many references in view cost time, because browsers draw dotted lines slowly. With all 250 in view, WebKit needs
  about 130 ms for each step, which is clearly visible. Zoomed in, where fewer are in view, a pan takes 16 ms and an edit
  29 ms there. With solid lines instead of dots, WebKit would need 29 instead of 170 ms in a trial. The dots stay,
  because they tell references from the tree, and few people will draw hundreds of them.
- More than 1,000 visible ideas were not measured in this way.
- Real devices, touch screens and Safari on a Mac were not measured.
