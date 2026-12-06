// 공지사항 조회. 로그인한 사용자 권한으로 DB 함수를 부르므로, 회원권이 유효한 회원과 관리자만 읽을 수 있습니다. (DB가 최종 판단)
import "server-only";
import { createAuthSupabase } from "@/lib/supabase/auth";

export type Notice = {
  id: number;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string; // 한국 시간 기준 날짜 "YYYY-MM-DD"
};

// 상단 고정 먼저, 그다음 최신순. 조회에 실패하면 오류를 던집니다. (화면에서 잡아서 처리)
export async function getNotices(limit = 50): Promise<Notice[]> {
  const supabase = await createAuthSupabase();
  const { data, error } = await supabase.rpc("get_notices", { p_limit: limit });
  if (error) {
    throw error;
  }
  const rows = (data ?? []) as { id: number; title: string; body: string; pinned: boolean; created_at: string }[];
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    pinned: row.pinned,
    // 등록 시각(UTC)을 한국 날짜로 바꿉니다.
    createdAt: new Date(row.created_at).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }),
  }));
}
