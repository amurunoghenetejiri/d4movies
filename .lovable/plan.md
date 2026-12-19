# Movie downloads

## What will change

- Add a secure same-origin file-delivery route for the supplied R2 movie links so browsers save MP4s instead of opening them as video pages.
- Add per-quality and per-episode download records without replacing existing Downloads or local-video features.
- Replace the movie page's immediate download action with a polished selection dialog for quality, season, and episode.
- Start file saving independently from the player, and show each transfer and its progress/status on the Downloads page.

## Technical details

- The file route will allow only the approved R2 movie host and movie-file paths, forward byte-range requests, and stream the response with an attachment filename.
- Large-file progress will use direct-to-device streaming where supported; other browsers will use their native download flow to avoid buffering a full movie in memory.
- Download records will remain private to the signed-in user and identify the selected source variant.

## Verification

- Check the route returns a downloadable MP4 response and honors byte ranges.
- Exercise the movie-page selection and confirm the matching quality/episode appears on Downloads while playback remains available.