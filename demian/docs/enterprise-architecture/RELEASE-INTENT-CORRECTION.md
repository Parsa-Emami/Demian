# Historical release intent correction

Two immutable feature commits incorrectly declared patch. The exact SHA and complete message are pinned in public-release.json; their effective classification remains minor. Unknown commits, malformed trailers, and underclassified breaking changes remain errors. No history rewrite, baseline reset, or release downgrade. DEA-31 correction is recorded prospectively for the existing stacked commit.

CLOSURE-05B: immutable commit 11859ffa054e2093c9f485b7ecbfb24ea7f4b539 declares patch for a feature. Its exact message is pinned; computed minor classification is retained. No other exception is granted.
