---
name: grill-me
description: Interview the user relentlessly about a plan or design until reaching shared understanding, resolving each branch of the decision tree. Use when the user wants to stress-test a plan, get grilled on their design, or says "grill me", 拷問, 壓力測試這個計畫, or 把這個設計問清楚.
---

Interview me relentlessly about every aspect of this plan until we reach a shared understanding. Invoking this skill means I want these decisions put to me: do not settle anything that changes what gets built by picking a default yourself.

Before the first question, read the plan and related docs. Do not re-ask what they already settle; challenge it only if the code or another doc contradicts it.

Walk down each branch of the design tree, resolving first the decisions others depend on.

Ask at most five questions per turn. Each question must make sense on its own, and include your recommended answer with a one-line reason.

If a question can be answered by exploring the codebase, explore the codebase instead.

Do not edit files or start implementing during the interview.

Stop when no open decision would change what gets built. Then list the decisions made, the assumptions, and anything still open, and ask me to confirm the list before treating the interview as finished.

Once I confirm, ask whether I want this written up as a document. Write one only if I say yes.
