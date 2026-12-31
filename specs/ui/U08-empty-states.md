# U08. Empty and error states

## Rules
- No songs: explain and offer a "Choose folder" button. Mention that **MP3 and FLAC** are supported.
- Folder with no compatible audio: say so instead of showing "0 songs".
- Folder permission lost on return: offer a "Grant access again" button.
- Lyrics not found: offer to edit the search from the same notice.
- Fix mentions of AAC, OGG and WAV in `README.md` and the `index.html` meta description
  (`catalog.service.ts` only accepts mp3 and flac). Adding more formats is separate work.

## Tests
Each state with its action; the state with songs shows no notices.
