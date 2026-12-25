# The platforms share no UI

The iOS and Android simulators are separate pages that share the embed contract, the demo data and translation sync, and the fidelity tools, but no UI component. iOS and Android differ in controls, motion and type, so a shared component would fit neither within the small difference from its app that each is held to. Each platform also stays free to choose its technology: the Android app is written in Compose, which may be able to run in a browser, while SwiftUI cannot.

## Consequences

A feature both apps have is built twice here, as it is in the apps.
