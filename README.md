# Deadline Decoder

**Make the brief make sense.** Deadline Decoder turns assignment instructions into an editable plan with suggested work sessions, a requirement checklist, progress tracking, and calendar or Markdown exports.

## Run it

Open `index.html` in a modern browser. There is no build step, framework, account, or API key. The application logic runs in your browser; assignment text and plans are saved to local browser storage on your device.

## Use it

1. Paste your assignment brief (include the rubric if you have it), or load the built-in sample.
2. Check the detected deadline and set your available weekly time and first work day.
3. Decode the brief to create a suggested route with estimated session lengths.
4. Edit step names, mark work complete, add or remove steps, and review the requirements it spotted.
5. Save a Markdown checklist or import the `.ics` calendar file into your calendar app.

## How it works

This is a transparent, local-first heuristic planner. It recognises common date formats and relative dates, scans for common submission and rubric requirements, and makes a flexible schedule by distributing a set of project checkpoints between the chosen start day and deadline. A short  rescue plan  is used for near deadlines. It does not send the brief to an AI service.

The generated plan is a starting point, not a claim that the app understands every subject or instruction. Review every date and compare its checklist with the original assignment. If a deadline is absent or ambiguous, enter it yourself.

## Privacy and limits

- No account, analytics, tracking, or server upload.
- Plans are stored in `localStorage` in the current browser. Clearing site data removes them.
- Deadline and rubric detection use simple text patterns; they can miss or misread context.
- The app is an organisation aid, not a replacement for the assignment brief, teacher instructions, or accommodations.
- Google Fonts are loaded online for typography; the app itself works without them using system fallbacks.

## Built with

Vanilla HTML, CSS, and JavaScript. No build tool or runtime dependency.

## Licence

MIT. See [LICENSE](LICENSE).

