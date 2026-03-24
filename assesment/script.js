// This stores all the values from the CSV file (like A1=41, A5=2, etc.)
var tableData = {};

// These are the default rows for Table 2
var table2Rows = [
    { name: "Alpha",   formula: "A5 + A20" },
    { name: "Beta",    formula: "A15 / A7" },
    { name: "Charlie", formula: "A13 * A12" }
];

// When the page loads, fetch the CSV and set everything up
document.addEventListener("DOMContentLoaded", function () {
    fetch("Table_Input.csv")
        .then(function (response) {
            return response.text();
        })
        .then(function (csvText) {
            fillTable1(csvText);
            fillTable2();
            calculateResults();
        });
});

// Read the CSV text and fill Table 1
function fillTable1(csvText) {
    var lines = csvText.trim().split("\n");
    var table1Body = document.querySelector("#table1 tbody");

    // Start at 1 to skip the header line
    for (var i = 1; i < lines.length; i++) {
        var parts = lines[i].trim().split(",");
        var key = parts[0].trim();          // e.g. "A1"
        var value = parseInt(parts[1], 10);  // e.g. 41

        // Save into our data object
        tableData[key] = value;

        // Create a row and add it to Table 1
        var row = document.createElement("tr");
        row.innerHTML = "<td>" + key + "</td><td>" + value + "</td>";
        table1Body.appendChild(row);
    }
}

// Build the editable rows in Table 2
function fillTable2() {
    var table2Body = document.querySelector("#table2 tbody");
    table2Body.innerHTML = "";

    for (var i = 0; i < table2Rows.length; i++) {
        var row = document.createElement("tr");
        row.innerHTML =
            "<td>" + table2Rows[i].name + "</td>" +
            '<td><input id="formula-' + i + '" value="' + table2Rows[i].formula + '"></td>' +
            '<td class="result-cell" id="result-' + i + '">—</td>';
        table2Body.appendChild(row);
    }
}

// Go through each row in Table 2 and calculate the answer
function calculateResults() {
    var errorBox = document.getElementById("error-msg");
    errorBox.textContent = "";

    for (var i = 0; i < table2Rows.length; i++) {
        var input = document.getElementById("formula-" + i);
        var resultCell = document.getElementById("result-" + i);
        var formula = input.value.trim();

        var answer = solveFormula(formula);

        if (answer.error) {
            resultCell.textContent = "Error";
            errorBox.textContent = table2Rows[i].name + ": " + answer.error;
            return; // Stop on first error
        }

        // Show as whole number
        resultCell.textContent = Math.trunc(answer.value);
    }
}

function solveFormula(text) {

    // Step 1: Break the text into small pieces (tokens)
    var pieces = [];
    var i = 0;

    while (i < text.length) {
        var char = text[i];

        // Skip spaces
        if (char === " ") {
            i++;
            continue;
        }

        // Operators and parentheses
        if (char === "+" || char === "-" || char === "*" || char === "/" ||
            char === "(" || char === ")") {
            pieces.push({ type: "operator", value: char });
            i++;
            continue;
        }

        // References like A5, A20 (starts with a letter)
        if ((char >= "A" && char <= "Z") || (char >= "a" && char <= "z")) {
            var ref = "";
            while (i < text.length && text[i] !== " " && text[i] !== "+" &&
                   text[i] !== "-" && text[i] !== "*" && text[i] !== "/" &&
                   text[i] !== "(" && text[i] !== ")") {
                ref = ref + text[i];
                i++;
            }
            // Look up the value in our data
            var upperRef = ref.toUpperCase();
            if (tableData[upperRef] === undefined) {
                return { error: "Unknown reference: " + ref };
            }
            pieces.push({ type: "number", value: tableData[upperRef] });
            continue;
        }

        // Plain numbers like 10, 255
        if (char >= "0" && char <= "9") {
            var num = "";
            while (i < text.length && text[i] >= "0" && text[i] <= "9") {
                num = num + text[i];
                i++;
            }
            pieces.push({ type: "number", value: parseInt(num, 10) });
            continue;
        }

        // error handling
        return { error: "Invalid character: " + char };
    }

    // Step 2: Calculate following math order of operations
    var position = 0;

    // Look at the current piece without moving forward
    function currentPiece() {
        if (position < pieces.length) {
            return pieces[position];
        }
        return null;
    }

    // Get the current piece and move to the next one
    function nextPiece() {
        var piece = pieces[position];
        position++;
        return piece;
    }

    // Handle + and - (lowest priority)
    function solveAddSubtract() {
        var result = solveMultiplyDivide();

        while (currentPiece() !== null && currentPiece().type === "operator" &&
               (currentPiece().value === "+" || currentPiece().value === "-")) {
            var op = nextPiece().value;
            var right = solveMultiplyDivide();
            if (op === "+") {
                result = result + right;
            } else {
                result = result - right;
            }
        }
        return result;
    }

    // Handle * and / (higher priority than + and -)
    function solveMultiplyDivide() {
        var result = solveBracketsOrNumber();

        while (currentPiece() !== null && currentPiece().type === "operator" &&
               (currentPiece().value === "*" || currentPiece().value === "/")) {
            var op = nextPiece().value;
            var right = solveBracketsOrNumber();
            if (op === "*") {
                result = result * right;
            } else {
                if (right === 0) {
                    throw new Error("Cannot divide by zero");
                }
                result = result / right;
            }
        }
        return result;
    }

    // Handle parentheses () or just a plain number
    function solveBracketsOrNumber() {
        var piece = currentPiece();

        if (piece === null) {
            throw new Error("Unexpected end of formula");
        }

        // If it's an opening bracket, solve what's inside
        if (piece.type === "operator" && piece.value === "(") {
            nextPiece(); // skip the "("
            var result = solveAddSubtract();
            if (currentPiece() === null || currentPiece().value !== ")") {
                throw new Error("Missing closing bracket )");
            }
            nextPiece(); // skip the ")"
            return result;
        }

        // If it's a number, just return it
        if (piece.type === "number") {
            nextPiece();
            return piece.value;
        }

        throw new Error("Unexpected: " + piece.value);
    }

    // Step 3: Run the calculation and return the result
    try {
        var finalAnswer = solveAddSubtract();
        if (position < pieces.length) {
            return { error: "Unexpected: " + pieces[position].value };
        }
        return { value: finalAnswer };
    } catch (e) {
        return { error: e.message };
    }
}
