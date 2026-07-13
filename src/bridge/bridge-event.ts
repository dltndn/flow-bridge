interface BridgeEventBase {
  source: string;
  deliveryId: string;
  routingKey: string;
  threadKey: string;
  thread: {
    title: string;
    body: string;
  };
}

export type BridgeEvent = BridgeEventBase &
  (
    | {
        kind: 'thread';
        comment?: never;
      }
    | {
        kind: 'comment';
        comment: {
          body: string;
        };
      }
  );
