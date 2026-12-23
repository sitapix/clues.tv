import { formatDollarValueString } from "../../misc/client-utils";

// green and red look the same to a lot of people, so there's always a sign
export default function ScoreChange({ change }: { change: number }) {
    return (
        <span className={`score-change score-text ${change > 0 ? "correct" : "incorrect"}`}>
            {change > 0 ? "+" : ""}
            {formatDollarValueString(change)}
        </span>
    );
}
