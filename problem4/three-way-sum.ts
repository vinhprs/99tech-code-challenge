//  Way 1: using a for loop
function sum_to_n_a(n: number): number {
  // Time Complexity: O(n) - loops through n iterations
  // Space Complexity: O(1) - only uses a constant
  // Efficiency: straightforward but requires n operations
  let sum = 0;
  for (let i = 1; i <= n; i++) {
    sum += i;
  }
  return sum;
}

// Way 2: Using mathematical formula
function sum_to_n_b(n: number): number {
  // Time Complexity: O(1) - just arithmetic operations
  // Space Complexity: O(1) - no extra space needed
  // Efficiency: best - executes in constant time regardless of the input size
  return (n * (n + 1)) / 2;
}

// Way 3: Using recursion
function sum_to_n_c(n: number): number {
  // Time Complexity: O(n) - recursive calls
  // Space Complexity: O(n) - call stack grows to depth n
  // Efficiency: worst - takes O(n) time and uses O(n) space
  if (n === 0) return 0;
  return n + sum_to_n_c(n - 1);
}

// const res = sum_to_n_a(5);
// console.log(res);
