import { useSubtaskLayout } from "../hooks/useSubtaskLayout.ts";
import SegmentedControl from "./SegmentedControl.tsx";

/** Switch between subtasks under their parents and every task on its own, for the board and All Tasks alike. */
export default function SubtaskLayoutControl({ size = "md" }: { size?: "sm" | "md" }) {
	const [layout, setLayout] = useSubtaskLayout();
	return (
		<SegmentedControl
			aria-label="Subtask layout"
			size={size}
			value={layout}
			onChange={setLayout}
			options={[
				{ value: "grouped", label: "Grouped", title: "Show subtasks under their parent" },
				{ value: "flat", label: "Flat", title: "Show every task on its own" },
			]}
		/>
	);
}
