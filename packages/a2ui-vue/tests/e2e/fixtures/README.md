# E2E replay fixtures

Recorded A2UI v0.9 server→client message streams, vendored **verbatim** from the
official A2UI repository (reference checkout at
`C:/Users/Jason/Documents/github/a2ui`, read-only — never modify the source).

## Official example streams (primary fixtures)

| File | Source path in the reference repo |
|------|-----------------------------------|
| `booking_form.json` | `samples/agent/adk/restaurant_finder/examples/0.9/booking_form.json` |
| `confirmation.json` | `samples/agent/adk/restaurant_finder/examples/0.9/confirmation.json` |
| `single_column_list.json` | `samples/agent/adk/restaurant_finder/examples/0.9/single_column_list.json` |
| `two_column_list.json` | `samples/agent/adk/restaurant_finder/examples/0.9/two_column_list.json` |

Each file is a JSON array of A2UI v0.9 messages (`createSurface` /
`updateComponents` / `updateDataModel`) exactly as the recorded
restaurant_finder agent emitted them. They are official sample data from the
A2UI project (Apache-2.0).

## Supplementary shell mock stream

- `restaurantList.shellMock.ts` — the "find restaurants" message stream from the
  official React shell's built-in mock mode
  (`samples/client/react/shell/src/mock/restaurantMessages.ts`, Apache-2.0,
  Google LLC), vendored as a TS module. It carries a 5-restaurant New York data
  set with Markdown `infoLink` values that the 4 JSON fixtures do not cover, so
  it is used for one additional screen (full list + markdown link rendering).
  The booking/confirmation message builders in that file are structurally
  identical to `booking_form.json` / `confirmation.json` (with the `[...]`
  placeholders filled in by the agent), so the JSONs remain the primary
  fixtures for those screens.
