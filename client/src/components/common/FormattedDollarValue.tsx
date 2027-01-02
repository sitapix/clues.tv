interface FormattedDollarValueProps {
    value: number;
}

// a dollar value that looks like the ones on the board
export default function FormattedDollarValue({ value }: FormattedDollarValueProps) {
    return (
        <span className={"dollar-value"}>
            {value < 0 && "-"}
            <span className={"dollar-sign"}>$</span>
            {Math.abs(value).toLocaleString("en-US")}
        </span>
    );
}
