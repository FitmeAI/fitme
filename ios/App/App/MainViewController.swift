import UIKit
import Capacitor

/// Registers FitMe's own native plugin with the Capacitor bridge.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(FitMeMediaPlugin())
    }
}
