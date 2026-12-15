// Front Door shares no actions with other agent sites. Its private profile is never
// readable from outside this page, so the bridge registers nothing.
class BridgeActions {
  static registerActions() {
    // Nothing to share.
  }
}

export const registerActions = BridgeActions.registerActions;
