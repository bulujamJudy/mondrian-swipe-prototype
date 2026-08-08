# Mondrian Swipe Prototype

An interactive browser prototype that turns an uploaded image into a Piet Mondrian-inspired rectangular artwork.

## Try Locally

Open `index.html` directly in a browser, or run:

```sh
npm run serve
```

Then open `http://localhost:4173`.

## Interaction

- Upload an image or use the built-in sample.
- Swipe through colored areas to split touched rectangles.
- Swipe across or along black dividers to merge cells when they can form one rectangle.
- Use the stroke-width slider to resize all black strokes in real time.
- Nearby parallel split lines auto-align to avoid tiny accidental gaps.

## Test

```sh
npm test
```
