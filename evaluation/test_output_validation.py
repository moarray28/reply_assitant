import unittest

from python.agent_service.output_validation import validate_draft_output


class DraftOutputValidationTests(unittest.TestCase):
    def test_valid_output_with_retrieved_policy_id(self):
        result = validate_draft_output(
            '{"response":"We can help with the damaged item.","cited_policy_ids":["policy-1"]}',
            {"policy-1"},
        )
        self.assertEqual(result.cited_policy_ids, ["policy-1"])

    def test_rejects_unknown_policy_id(self):
        with self.assertRaisesRegex(ValueError, "outside the retrieved"):
            validate_draft_output(
                '{"response":"We can refund this.","cited_policy_ids":["other-brand-policy"]}',
                {"policy-1"},
            )

    def test_rejects_missing_citations_and_malformed_json(self):
        with self.assertRaises(Exception):
            validate_draft_output('{"response":"Answer without evidence","cited_policy_ids":[]}', {"policy-1"})
        with self.assertRaises(Exception):
            validate_draft_output('not json', {"policy-1"})

    def test_rejects_duplicate_ids(self):
        with self.assertRaisesRegex(ValueError, "duplicate"):
            validate_draft_output(
                '{"response":"Answer","cited_policy_ids":["policy-1","policy-1"]}',
                {"policy-1"},
            )

    def test_rejects_unexpected_fields_and_blank_response(self):
        with self.assertRaises(Exception):
            validate_draft_output(
                '{"response":"Answer","cited_policy_ids":["policy-1"],"sent":true}',
                {"policy-1"},
            )
        with self.assertRaises(Exception):
            validate_draft_output('{"response":"   ","cited_policy_ids":["policy-1"]}', {"policy-1"})


if __name__ == "__main__":
    unittest.main()
