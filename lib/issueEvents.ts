import { EventEmitter } from "events";

export type IssueEventPayload = {
  repoFullName: string;
  issue: Record<string, any>;
  receivedAt: number;
};

class IssueEventBus extends EventEmitter {
  emitIssue(event: IssueEventPayload) {
    this.emit("issue", event);
  }

  onIssue(listener: (event: IssueEventPayload) => void) {
    this.on("issue", listener);
  }

  offIssue(listener: (event: IssueEventPayload) => void) {
    this.off("issue", listener);
  }
}

export const issueEventBus = new IssueEventBus();
issueEventBus.setMaxListeners(64);
