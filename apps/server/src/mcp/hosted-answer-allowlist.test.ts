import { afterEach, describe, expect, it } from "bun:test";

import { hosted } from "./hosted";
import * as Questions from "../questions/service";
import * as edit from "../plan/edit";
import * as Plan from "../plan/service";
import * as Rooms from "../rooms";
import { checkpointSource, openPlan } from "../testing/plan";

import type { HostedAuth } from "../auth/routes";
import type { GitHubUser } from "../github/client";

let roomsToClear: Rooms.Room[] = [];
let plansToClose: Plan.Plan[] = [];

afterEach(async () => {
	for (let room of roomsToClear.splice(0)) Rooms.forget(room);
	for (let plan of plansToClose.splice(0)) await Plan.close(plan);
});

/** Hosted authentication over the in-memory plan fixture. Chopin's own
 * access check is satisfied: every caller holds push on the repository. */
function authority(context: Awaited<ReturnType<typeof openPlan>>): HostedAuth {
	return {
		config: { origin: "http://chopin.test" },
		storage: context.storage,
		github: {
			async repository(_token: string, owner: string, name: string) {
				if (owner !== "owner" || name !== "repository") throw new Error("unknown repository");
				return { id: "R_test", owner, name, permissions: { pull: true, push: true, admin: false } };
			},
		},
		admission: {},
		sessions: { forUser: async () => undefined },
		machines: {},
		pairings: {},
		clock: () => new Date(),
	} as unknown as HostedAuth
}

function caller(login: string) {
	return { oauthToken: "token", user: { id: `U_${login}`, login } as GitHubUser };
}

/** Another document in the same repository and storage as `context`, made
 * from the document `from` — the lineage `orchestrate answer` requires of
 * the document it answers. */
async function openCreatedPlan(
	context: Awaited<ReturnType<typeof openPlan>>,
	from: string,
	source: string,
) {
	let channel = await context.storage.channels.create({
		repositoryId: "R_test",
		repositoryOwner: "owner",
		repositoryName: "repository",
		createdBy: "U_test",
		now: context.now,
		id: crypto.randomUUID(),
		title: `Created ${crypto.randomUUID()}`,
		createdFrom: from,
	});
	await checkpointSource(context.storage, context.lease, channel.id, source, {}, context.now);
	return Plan.open(channel.id, context.backend, context.server);
}

/** A source document, the document made from it, and one open choice card
 * in the latter. */
async function withOpenCard() {
	let context = await openPlan("# Source\n\nThe plan that follows was made from this.\n");
	let plan = await openCreatedPlan(
		context,
		context.channel.id,
		"# Release plan\n\nDeploy the new service.\n",
	);
	// `orchestrate` writes its index of created documents back into the
	// source; the source is only a record from here on, so it is not held
	// open.
	await Plan.close(context.plan);
	plansToClose.push(plan);
	let channel = (await context.storage.channels.get(plan.id))!;
	let question = {
		header: "Choice",
		question: "Which database should we use?",
		description: "Pick the primary backing store.",
		multiple: false,
		options: [
			{ label: "PostgreSQL", description: "Relational store" },
			{ label: "SQLite", description: "Embedded store" },
		],
	};
	// captureDecisions identifies the options itself, so the option id is
	// read back from the record it created.
	let captured = await Questions.captureDecisions(plan, context.server, channel.id, {
		revision: plan.revision,
		questions: [{
			...question,
			key: `key-${Math.random().toString(36).slice(2, 12)}`,
			blocks: [{ index: 1, digest: edit.outline(plan)[1]!.digest }],
		}],
	});
	let cardId = captured.decisions[0]!.id;
	let record = plan.records.get(cardId)!;
	let held = Rooms.hold(channel.id);
	held.room.plan = plan;
	roomsToClear.push(held.room);
	return {
		context,
		channel,
		cardId,
		cardOpen: () => plan.records.get(cardId)!.status === "open" && plan.questions.open.has(cardId),
		answeredBy: () => plan.records.get(cardId)!.resolver,
		answer: (idempotencyKey: string) => ({
			id: channel.id,
			decisionId: cardId,
			revision: plan.questions.open.get(cardId)!.revision,
			optionIds: [record.definition.questions[0]!.options[0]!.id],
			idempotencyKey,
		}),
	};
}

describe("answering through the coordination tools", () => {
	it("where the operator named approvers, only they answer", async () => {
		let card = await withOpenCard();
		let options = hosted(authority(card.context), { lease: () => card.context.lease }, {}, { approvers: ["alice"] });

		// Chopin's own rule is satisfied — bob holds push — and is not enough.
		let refused = await options.answerDecision!.answer(caller("bob"), card.answer("answer-1"));
		expect(refused).toEqual({ kind: "refused", refusal: { code: "repository-forbidden" } });
		expect(card.cardOpen()).toBe(true);

		let answered = await options.answerDecision!.answer(caller("Alice"), card.answer("answer-2"));
		expect(answered.kind).toBe("answered");
		expect(card.answeredBy()).toBe("Alice");
	});

	it("a caller the operator later names can answer with the key its refusal used", async () => {
		// A refusal claims nothing: the same caller, the same key, the same
		// answer — once allowed — is a first answer, not a conflict.
		let card = await withOpenCard();
		let denied = hosted(authority(card.context), { lease: () => card.context.lease }, {}, { approvers: ["alice"] });
		let input = card.answer("answer-once");
		expect(await denied.answerDecision!.answer(caller("bob"), input)).toEqual({
			kind: "refused",
			refusal: { code: "repository-forbidden" },
		});
		expect(card.cardOpen()).toBe(true);

		let allowed = hosted(authority(card.context), { lease: () => card.context.lease }, {}, { approvers: ["alice", "bob"] });
		let answered = await allowed.answerDecision!.answer(caller("bob"), input);
		expect(answered.kind).toBe("answered");
		if (answered.kind === "answered") expect(answered.result.replayed).toBe(false);
	});

	it("orchestrate's answer action answers under the same rule", async () => {
		// `orchestrate answer` is chopin's second MCP entry point to the
		// settle effect. It has to meet the same gate as `answer_decision`:
		// were a later change to route around it, every other test here
		// would still pass and the boundary would be open.
		let card = await withOpenCard();
		let options = hosted(authority(card.context), { lease: () => card.context.lease }, {}, { approvers: ["alice"] });
		let request = (idempotencyKey: string) => {
			let { id: _id, ...answer } = card.answer(idempotencyKey);
			return {
				id: card.context.channel.id,
				arguments: { operation: "answer" as const, target: card.channel.id, ...answer },
			};
		};

		let refused = await options.orchestrate!.orchestrate(caller("bob"), request("orch-1"));
		expect(refused.ok).toBe(false);
		if (!refused.ok) expect(refused.reason).toBe("repository-forbidden");
		expect(card.cardOpen()).toBe(true);

		let answered = await options.orchestrate!.orchestrate(caller("alice"), request("orch-2"));
		expect(answered.ok).toBe(true);
		expect(card.cardOpen()).toBe(false);
		expect(card.answeredBy()).toBe("alice");
	});

	it("where no approvers were named, chopin's own access rule stands", async () => {
		let card = await withOpenCard();
		let options = hosted(authority(card.context), { lease: () => card.context.lease }, {});
		let outcome = await options.answerDecision!.answer(caller("bob"), card.answer("answer-3"));
		expect(outcome.kind).toBe("answered");
	});
});
