import { describe, expect, test } from "bun:test";
import guide from "../guidelines/task-schema.md" with { type: "text" };
import { getInstructionGuideByKey, getWorkflowGuideByKey } from "../mcp/workflow-guides.ts";
import {
	FIELD_ATTRIBUTES,
	FIELD_TYPES,
	getDefaultTaskSchema,
	HEADER_ATTRIBUTES,
	parseTaskSchema,
	SECTION_ATTRIBUTES,
	SECTION_KINDS,
	UI_ATTRIBUTES,
	USER_ATTRIBUTES,
} from "../schema/index.ts";

const mentions = (name: string) => guide.includes(`\`${name}\``);

describe("task schema guide", () => {
	test("describes every option the schema checker accepts", () => {
		const coreFields = Object.entries(getDefaultTaskSchema().fields)
			.filter(([, field]) => field.core)
			.map(([key]) => key);
		const names = [
			...USER_ATTRIBUTES,
			...FIELD_ATTRIBUTES,
			...FIELD_TYPES,
			...coreFields,
			...SECTION_ATTRIBUTES,
			...SECTION_KINDS,
			...Object.keys(UI_ATTRIBUTES),
			...Object.values(UI_ATTRIBUTES).flat(),
			...HEADER_ATTRIBUTES,
		];
		expect(names.filter((name) => !mentions(name))).toEqual([]);
	});

	test("its complete example is a valid schema", () => {
		const example = guide.match(/```yaml\n(users:[\s\S]*?)```/)?.[1];
		expect(example).toBeDefined();
		const schema = parseTaskSchema(example ?? "");
		expect(schema.fields.outcome?.values).toEqual(["Delivered", "Declined", "Duplicate"]);
		expect(schema.ui.task_detail.header?.reference_field).toBe("client_ref");
	});

	test("is served by the CLI instructions and the MCP workflow guides", () => {
		expect(getInstructionGuideByKey("task-schema")?.resourceText).toBe(guide.trim());
		expect(getWorkflowGuideByKey("task-schema")?.uri).toBe("backlog://workflow/task-schema");
	});
});
