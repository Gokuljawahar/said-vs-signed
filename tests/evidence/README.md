# Angled photo, before the fix (December 24, 2026)

Simulated photo of page 2 of `samples/sample-1-four-differ.pdf`, sent to Sarvam Document AI Parse without straightening. `angled-before-fix.json` is the response, unedited except that its temporary signed download link was removed.

Result: 0 of 10 lines correct. Every table value moved up one row, with status `completed` and no warnings. "Policy term" was read as 10 years (the paper says 20), and life cover as ₹4,80,000 (the paper says ₹6,00,000).

# After the fix (attempt 1, December 24, 2026)

11 simulated photos: 10 correct, 1 retake (a page corner was outside the photo), 0 wrong but accepted. The same angled photo now reads 12 of 12 table rows correctly. Simulated photos only; no real photo of a policy table has been tested.

These results came from December 24 test scripts that have since been removed. The app does not use them, and its own photo code has not been written yet.
