# Prototype features

These features work from end to end with made-up people: what a patient does in the app is saved and appears on the website, and the other way round. Some parts are simulated, and **none of the clinical content has been reviewed**. They are for demonstrations, not for real patients.

## What is real and what is simulated

| Feature                      | Real                                                                                                     | Simulated or left out                                                                      |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Ask my physio (app)          | Typed questions, matching to an approved answer, reading it aloud, sending a question, reading the reply | Listening. The microphone offers example questions. Matching compares words and uses no AI |
| Questions and replies (web)  | Waiting questions, replies, suggesting a reply as a ready answer, the clinical lead's decision           | WhatsApp and email alerts. A physio sees questions only on the website                     |
| Today (web)                  | The list, the reasons, and the message a patient gets                                                    | It follows fixed rules and uses no AI                                                      |
| Visit summary (web)          | Every sentence is counted from records, and shows them. A clinician can mark one as wrong                | It fills in fixed sentences and uses no AI                                                 |
| Voice exercise partner (app) | It speaks, using the phone's own voice, and saves what the patient confirms                              | Listening. Buttons stand in for what the patient would say                                 |
| Strength check (app)         | The physio's switch, correcting the number, the saved result                                             | The camera films nothing, the count is made up, and the timer runs three times faster      |
| Measures and progress (web)  | Recording at the start, middle and end, and one patient's progress                                       | The measures are examples. The clinical lead has to choose the real ones                   |
| Group results (web)          | The filters and charts                                                                                   | All patients on the page are invented in the browser. It never reads the database          |

The screens say so where a part is simulated. No question, record or name is sent to an AI service.

## Rules to keep

1. **Words that suggest a symptom open the safety screen, before any answer.** The API checks for them (`apps/api/src/questions/urgent-words.ts`). The list is in English only and has not been reviewed.
2. **The app never writes an answer.** A patient sees an approved answer word for word, or their question goes to the clinic.
3. **Only the clinical lead approves a ready answer.** A physio can suggest one from a reply.
4. **Everyone on the Today list has a stated reason.** Two missed sessions in a row, unreviewed discomfort or a waiting question. One missed session is not a reason. Getting in touch starts the count of missed sessions again.
5. **The strength check is off until a physio switches it on for that patient.** The patient sees only the change since last time, and that one or two either way can be normal.
6. **A small change is not called an improvement.** In chair stands, fewer than 3 [may be normal variation](https://pmc.ncbi.nlm.nih.gov/articles/PMC7068475/).
7. **Group results hide groups of fewer than 5 people** and give no percentages below 10. They compare nobody with a control group, so they can't show that Step AI caused a change.
8. **Measurements, strength checks and flags can't be edited or deleted.** Database triggers refuse it.

## Before real patients use them

The [release list](release.md) names who has to settle what. Using real measurements across patients also needs a decision by the clinic and its privacy reviewer, because the privacy notice promises that patient data is not used for research.
