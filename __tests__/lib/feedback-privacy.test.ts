import { projectFeedbackForViewer } from "@/lib/feedback-privacy";

const row = {
  id: 7,
  user_id: "u-owner",
  name: "Mina",
  email: "mina@example.com",
  feedback_text: "رائع",
  rating: 9,
  is_public: true,
  admin_reply: null,
  replied_at: null,
  created_at: "2026-01-01",
  secret_future_column: "x",
};

describe("projectFeedbackForViewer", () => {
  it("anonymous viewers never see e-mail, user id or unknown columns", () => {
    const out = projectFeedbackForViewer(row, { isAdmin: false, userId: null });
    expect(out).not.toHaveProperty("email");
    expect(out).not.toHaveProperty("user_id");
    expect(out).not.toHaveProperty("secret_future_column");
    expect(out).toMatchObject({ id: 7, name: "Mina", feedback_text: "رائع", rating: 9 });
  });

  it("other signed-in users are treated like anonymous viewers", () => {
    const out = projectFeedbackForViewer(row, { isAdmin: false, userId: "someone-else" });
    expect(out).not.toHaveProperty("email");
    expect(out).not.toHaveProperty("user_id");
  });

  it("the author gets their own e-mail and user id back", () => {
    const out = projectFeedbackForViewer(row, { isAdmin: false, userId: "u-owner" });
    expect(out).toMatchObject({ email: "mina@example.com", user_id: "u-owner" });
    expect(out).not.toHaveProperty("secret_future_column");
  });

  it("admin sees the full row", () => {
    expect(projectFeedbackForViewer(row, { isAdmin: true, userId: "x" })).toEqual(row);
  });

  it("tolerates a schema without the optional name column", () => {
    const { name: _n, ...noName } = row;
    void _n;
    expect(() => projectFeedbackForViewer(noName, { isAdmin: false, userId: null })).not.toThrow();
  });
});
