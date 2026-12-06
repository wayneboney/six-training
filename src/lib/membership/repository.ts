// 로그인한 회원 본인의 회원권 요약. (뷰는 DB 규칙(RLS)으로 본인 것만 나옵니다) 홈 화면의 "내 회원권" 카드용
import "server-only";
import { createAuthSupabase } from "@/lib/supabase/auth";

export type MyMembership = {
  planName: string; // 예: "180일권(6개월)"
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  daysLeft: number | null; // 이미 시작했으면 남은 일수
  startsInDays: number | null; // 아직 시작 전이면 시작까지 남은 일수
  holdingUntil: string | null; // 홀딩 중이면 홀딩이 끝나는 날
};

// 이용 중이거나 예정인 회원권. 없거나 조회에 실패하면 null (홈 화면은 그대로 보이게 오류는 로그만 남김)
export async function getMyMembership(userId: string): Promise<MyMembership | null> {
  try {
    const supabase = await createAuthSupabase();
    const { data, error } = await supabase
      .from("member_membership_status")
      .select("plan_name, start_date, end_date, days_left, starts_in_days, holding_until")
      .eq("user_id", userId)
      .maybeSingle()
      .overrideTypes<
        {
          plan_name: string | null;
          start_date: string | null;
          end_date: string | null;
          days_left: number | null;
          starts_in_days: number | null;
          holding_until: string | null;
        },
        { merge: false }
      >();
    if (error) {
      console.error("[home] 회원권 조회 실패", error);
      return null;
    }
    if (!data || !data.plan_name || !data.start_date || !data.end_date) {
      return null;
    }
    return {
      planName: data.plan_name,
      startDate: data.start_date,
      endDate: data.end_date,
      daysLeft: data.days_left,
      startsInDays: data.starts_in_days,
      holdingUntil: data.holding_until,
    };
  } catch (error) {
    console.error("[home] 회원권 조회 실패", error);
    return null;
  }
}
