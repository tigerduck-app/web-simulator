# Hosts frame one deployment

The simulator is deployed once, on its own subdomain, and hosts show it in an iframe. An update reaches every host at once, and the iOS glass and layout see an unscaled 402 x 874 screen whatever the host does. `Origin-Agent-Cluster` also asks the browser to run it outside the host's process, which a page on the host's own origin cannot ask for; browsers may ignore it.

## Considered options

- **An npm package each host bundles:** no second origin, but the simulator would run on the host's main thread, meet its styles, and need a release of every host for each update.
- **A path on tigerduck.app:** the website could keep reaching into the frame, but it would share that page's process.

## Consequences

The website can no longer read the frame's window, so what it did there (stopping the hint, Escape, the picture for its link sweep) goes through messages.
