// A hand-written example, so people can see the graphs before adding a key.

globalThis.LCASample = {
  title: "Two Sum solved with nested loops",
  code: `class Solution:
    def twoSum(self, nums, target):
        for i in range(len(nums)):
            for j in range(i + 1, len(nums)):
                if nums[i] + nums[j] == target:
                    return [i, j]`,
  result: {
    verdict: { passed: true, summary: "Correct, but it checks every pair of numbers." },
    approach: {
      current: "Brute force",
      suggested: "Hash map",
      isOptimal: false,
      keyIdea: "Remember each number's index, and look up the number needed to reach the target.",
    },
    efficiency: {
      currentTime: "O(N^2)",
      suggestedTime: "O(N)",
      currentSpace: "O(1)",
      suggestedSpace: "O(N)",
      suggestions: "A hash map finds the matching number in one pass, using extra memory to save time.",
    },
    codeStyle: {
      readability: "Good",
      structure: "Good",
      suggestions: "Clear and short. enumerate() would avoid indexing nums[i] by hand.",
    },
  },
};
