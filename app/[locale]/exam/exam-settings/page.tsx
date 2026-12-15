"use client";
import ArLabel from "@/components/ArLabel";
import { useTranslations } from "next-intl";

import { Link, useRouter } from "@/i18n/navigation";
import { useEffect, useState } from "react";
import BackButton from "@/components/navigation/BackButton";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { useLoading } from "@/app/loading-context";
import { useStoredState } from "@/lib/use-stored-state";

type Category = {
  name: string;
  count: number;
};

export default function ExamSettings() {
  const tx = useTranslations("ExamUi");
  const router = useRouter();
  const { setLoading } = useLoading();

  // Remembered, so Back from the exam finds the same choices.
  const [questionCount, setQuestionCount] = useStoredState("group_exam_questions", 10);
  const [groupCount, setGroupCount] = useStoredState("group_exam_groups", 1);
  const [timePerGroup, setTimePerGroup] = useStoredState("group_exam_minutes", 10);
  const [categories, setCategories] = useState<Category[]>([]);
  const [chosen, setChosen] = useStoredState<string[] | null>("group_exam_categories", null);
  const [maxQuestions, setMaxQuestions] = useState(0);
  const selectedCategories = (chosen ?? categories.slice(0, 1).map((c) => c.name)).filter((name) => categories.some((c) => c.name === name));

  useEffect(() => {
    // Simulate page load completion
    const timer = setTimeout(() => {
      setLoading(false);
    }, 1000); // Adjust time as needed

    return () => clearTimeout(timer);
  }, [setLoading]);

  useEffect(() => {
    const loadCategories = async () => {
      try {
        const res = await fetch("/exam/simple.json");
        const data = await res.json();
        const loaded = data.map((cat: { category: string; questions: { length: number }[] }) => ({
          name: cat.category,
          count: cat.questions.length,
        }));

        setCategories(loaded);
        setMaxQuestions(
          loaded.reduce((sum: number, cat: Category) => sum + cat.count, 0)
        );
      } catch (err) {
        console.error("categories failed to load:", err);
      }
    };

    loadCategories();
  }, []);

  const handleCategoryToggle = (category: string) => {
    setChosen(
      selectedCategories.includes(category)
        ? selectedCategories.filter((c) => c !== category)
        : [...selectedCategories, category]
    );
  };

  const calculateMaxForSelected = () => {
    if (selectedCategories.length === 0) return 0;
    return Math.min(
      categories
        .filter((cat) => selectedCategories.includes(cat.name))
        .reduce((sum, cat) => sum + cat.count, 0),
      maxQuestions
    );
  };

  const handleStartExam = () => {
    const query = new URLSearchParams();
    query.set("questions", questionCount.toString());
    query.set("groups", groupCount.toString());
    query.set("time", timePerGroup.toString());
    query.set("categories", selectedCategories.join(","));

    router.push(`/exam/exam-settings/exam-groups?${query.toString()}`);
  };

  const selectedMax = calculateMaxForSelected();

  return (
    <div className="py-20">
      <div className="flex justify-center">
        <div className="w-full md:w-2/3">
          <Card className="shadow">
            <CardHeader className="bg-blue-700 text-white flex flex-row items-center justify-between">
              <BackButton
                fallbackUrl="/exam"
                className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white transition flex items-center justify-center"
                iconSize={16}
                title={tx("backToQuizzes")}
              />
              <h2 className="text-lg mb-0 font-bold">{tx("groupExamSettings")}</h2>
              <div className="w-24" />
            </CardHeader>

            <CardContent>
              {/* اختيار الفئات */}
              <div className="mb-16">
                <h5 className="text-lg mb-12">{tx("chooseCategories")}</h5>
                <div className="flex flex-wrap gap-8">
                  {categories.map((cat) => (
                    <Button
                      key={cat.name}
                      size="sm"
                      variant={selectedCategories.includes(cat.name) ? "default" : "outline"}
                      onClick={() => handleCategoryToggle(cat.name)}
                    >
                      <ArLabel>{cat.name}</ArLabel> ({cat.count})
                    </Button>
                  ))}
                </div>
              </div>

              {/* عدد الأسئلة */}
              <div className="mb-16">
                <label className="block mb-8">
                  {tx("questionsMax", { max: selectedMax })}
                </label>
                <Slider
                  aria-label={tx("numberOfQuestions")}
                  min={1}
                  max={selectedMax}
                  value={[questionCount]}
                  onValueChange={(value) => setQuestionCount(value[0])}
                  className="mb-8"
                />
                <div className="flex justify-between">
                  <span>1</span>
                  <span className="font-bold">{questionCount}</span>
                  <span>{selectedMax}</span>
                </div>
              </div>

              {/* عدد المجموعات */}
              <div className="mb-16">
                <label className="block mb-8">{tx("numberOfGroups")}</label>
                <Input
                  type="number"
                  min="1"
                  max="30"
                  value={groupCount}
                  onChange={(e) => setGroupCount(Number(e.target.value))}
                  placeholder={tx("enterTheNumberOfGroups")}
                />
              </div>

              {/* الوقت لكل مجموعة */}
              <div className="mb-16">
                <label className="block mb-8">{tx("timePerGroupMinutes")}</label>
                <Input
                  type="number"
                  min="1"
                  max="120"
                  value={timePerGroup}
                  onChange={(e) => setTimePerGroup(Number(e.target.value))}
                  placeholder={tx("enterTheTimePerGroup")}
                />
              </div>

              {/* الأزرار */}
              <div className="flex justify-between mt-16">
                <Link href="/exam">
                  <Button variant="secondary">{tx("back")}</Button>
                </Link>
                <Button
                  onClick={handleStartExam}
                  disabled={selectedCategories.length === 0 || questionCount < 1}
                  variant="default"
                >
                  {tx("startTheExam")}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
