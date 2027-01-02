# Performance

`npm run measure` measures the editor in Chromium, Firefox and WebKit and takes about a minute.
Nothing else should run meanwhile. It is not part of the tests, because times depend on the machine.

Each value is the median of 15 repetitions in milliseconds, from the action until the browser has
shown the result. **This includes the wait for the next frame, so about 16 ms is the best possible
value** on a screen with 60 frames per second.

Measured on 2 January 2027 with an Intel Core i7-13700H, Linux in WSL 2 on Windows, and the headless
browsers of Playwright 1.65.2, which draw without a graphics card:

| Browser      | Ideas shown              | First display | Edit a title | Collapse or expand | Pan | Drag |
| ------------ | ------------------------ | ------------- | ------------ | ------------------ | --- | ---- |
| Chromium 159 | 100                      | 17            | 17           | 18                 | 17  | 15   |
|              | 500                      | 30            | 17           | 16                 | 17  | 15   |
|              | 1,000                    | 59            | 16           | 18                 | 17  | 15   |
|              | 500, with 250 references | 48            | 25           | 24                 | 24  | 14   |
|              | 500, each in a new level | 34            | 16           | 12                 | 17  | 14   |
| Firefox 159  | 100                      | 16            | 16           | 17                 | 17  | 13   |
|              | 500                      | 40            | 16           | 23                 | 17  | 14   |
|              | 1,000                    | 79            | 15           | 31                 | 16  | 15   |
|              | 500, with 250 references | 67            | 34           | 34                 | 17  | 15   |
|              | 500, each in a new level | 53            | 17           | 25                 | 16  | 14   |
| WebKit 27.2  | 100                      | 16            | 16           | 16                 | 16  | 13   |
|              | 500                      | 50            | 20           | 26                 | 24  | 14   |
|              | 1,000                    | 94            | 28           | 45                 | 41  | 15   |
|              | 500, with 250 references | 170           | 136          | 129                | 134 | 15   |
|              | 500, each in a new level | 59            | 27           | 19                 | 19  | 14   |

Every idea has four children, except in the last tree. The references have labels and lead across the whole tree. "Drag" is measured from the time stamp of the
pointer event to the updated preview.

- Up to 1,000 visible ideas without references, edits, panning and dragging finish within one frame in Chromium and
  Firefox. WebKit needs up to three frames.
- The small map costs little. With 1,000 ideas, zoomed in so that the map is shown, a pan took 17 ms with
  and without it in Chromium and Firefox, and 19 instead of 16 ms in WebKit. An edit took the same time with
  and without it, give or take 1 ms.
- Only the first display and large collapses grow noticeably with the number of ideas. Each redraw
  computes the whole layout, for the reasons in
  [Design decisions](decisions.md#redraw-everything-touch-only-what-differs).
- Many references in view cost time, because browsers draw dotted lines slowly. With all 250 in view, WebKit needs
  about 130 ms for each step, which is clearly visible. Zoomed in, where fewer are in view, a pan takes 16 ms and an edit
  31 ms there. With solid lines instead of dots, WebKit would need 29 instead of 170 ms in a trial. The dots stay,
  because they tell references from the tree, and few people will draw hundreds of them.
- More than 1,000 visible ideas were not measured in this way.
- Real phones and tablets and Safari on a Mac were not measured.
