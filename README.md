# Roam Report

A tool for generating after action reports for a fleet roam.

# Usage

Currently hosted here: https://roamreport.unfinishedprojects.xyz/

Input: A fleet chat log.
Output: A discord formatted post of your triumphs and failures.

Chat lines use `[ YYYY.MM.DD HH:MM:SS ] Pilot Name > message` with valid UTC timestamps.
If a line does not match that format but starts with `[` and a date shaped like
`YYYY.MM.DD` or `YYYY-MM-DD` (one or two digit month/day also recognized), or has
a bracketed prefix followed by text and a whitespace-prefixed `>`, the report
stops with a line-numbered error before requests. Correct the line and retry.
This catches recognizable damaged chat lines without guessing every possible
corruption. Other unmatched text is ignored; extra plain pilot names retain
their existing behavior. At least one timestamped chat line and one pilot are required.

The tool generates a list of kills that the pilots found in the fleet chat log participated in. You can then manually deselect kills you're not interested in.

Finally, generate an after action report template to be used in a discord post.

# AI Usage Disclaimer

ClaudeAI was used to assist in updating this to work with current ESI and zKillboard API implementation as well us updating the look of the page.
