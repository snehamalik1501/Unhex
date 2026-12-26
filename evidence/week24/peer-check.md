# Independent reproduction request

**Status**  Pending. This is a local review request. No independent reviewer has yet confirmed the results.

Please work from the extracted release archive in a new directory. Record your operating system, browser version, date and the first step where your result differs. Leave steps you could not perform marked unverified.

- [ ] Follow the [integrity check](setup.md) before opening the demo.
- [ ] Disconnect from the network. Open Portfolio.html. Check that the video plays and the architecture diagram loads.
- [ ] Open **Explore the demo** and confirm the six direct packages and one unused candidate. Switch to the cycle example and identify both nodes.
- [ ] Open the offline report viewer. Select **is-number**. Confirm the pre-existing delivery failure appears without a new one.
- [ ] Choose **lodash** and trace checkout.ts. Confirm one direct path, two indirect paths and a startup failure blocking the candidate tests.
- [ ] Choose **lodash + fix**. Read the diff and identify which test still fails. Verify the source references for one recommendation.
- [ ] Compare the [example PDF](../../output/pdf/Unhex-lodash.pdf) with [its JSON](../../output/pdf/Unhex-lodash.json). Record any mismatch.
- [ ] If Windows and Node are available, try the private CLI installation and staged recovery in the setup guide. Do not overwrite an existing installation.

| Reviewer | Date and environment | Passed steps | Blocked or different results |
| --- | --- | --- | --- |
| Pending | Unverified | Unverified | Awaiting a separate reviewer |

Keep the completed review with the local project. Do not publish the archive or share credentials.
