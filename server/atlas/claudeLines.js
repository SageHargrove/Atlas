/* How a thing is written down so Atlas can take it in. The same words go to Claude
   whether it is asked by hand or through its own door. */
import { KIND_LABELS } from "../../client/rules/kinds.js";

export const gridOf = `One thing on each line, like these. Leave a field empty if you don't know it.
project | name | the next step | step; step; [x] step that is done | owner/repo | active, back (paused), or dream
event | 2027-03-09 13:00 | what it is
deadline | 2027-03-09 | what is due
job | company | job title | saved, applied, talking, interview, offer, or over | date of what's next | what's next | city or Remote | link
trip | 2027-03-05 | where
birthday | name | 03-14, or 1990-03-14 | gift idea | how much
cert | name | passed, studying, or planned | exam or pass date
habit | name
upkeep | what needs doing | every how many days
read | title
play | title
watch | title
save | what for | how much | how much a month | by when
idea | the idea or feedback | the project it is for
past | 2025-08-01 | something that happened
work | the job types to look for, with commas between: ${KIND_LABELS.map(([, n]) => n).join(", ")}
partner | name | job types to look for beside yours, from the same list
employer | company | link to its job board (Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Workable, Recruitee or JazzHR)
city | name | a note about it`;
