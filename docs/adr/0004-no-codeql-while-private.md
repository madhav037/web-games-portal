# Semgrep, not CodeQL, while the repo is private

CodeQL's licence forbids running it on private code without a paid GitHub Advanced Security / Code Security seat (~$30 per committer per month). The repo is private, so static security analysis is Semgrep (free rules) as a CI job on every PR, plus the Trail of Bits `static-analysis` skill used deliberately on auth, admin and pre-launch reviews. Revisit if the repo goes public or the budget allows Code Security.
