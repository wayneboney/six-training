// 홈 화면의 "내 예약" 요약. 회원권이 유효한 일반회원에게만 나타납니다.
//   앞으로 들을 예약(또는 대기)이 있으면 목록, 없으면 "수업 예약하기" 버튼을 보여 줍니다.
// 관리자이거나, 로그인 전이거나, 회원권이 유효하지 않거나, 조회에 실패하면 아무것도 그리지 않아서 홈 화면은 그대로입니다.
import Link from "next/link";
import { connection } from "next/server";
import { classLabelsKo } from "@/data/timetable";
import { getMemberIfSignedIn, hasContentAccess } from "@/lib/auth/member";
import { addDaysToKey, parseDateKey, seoulTodayKey, weekdayLabels } from "@/lib/date";
import { getMyReservations, type MyReservation } from "@/lib/reservations/repository";

const SHOW_MAX = 3; // 홈에 보여 줄 최대 개수 (나머지는 "외 N건")

// 날짜와 요일을 항상 보여 줍니다. 오늘/내일이면 앞에 붙임: "오늘 12/6(일)", "내일 12/7(월)", 그 밖에는 "12/9(수)"
function dayLabel(date: string, today: string): string {
  const { year, month, day } = parseDateKey(date);
  const text = `${month + 1}/${day}(${weekdayLabels[new Date(year, month, day).getDay()]})`;
  if (date === today) return `오늘 ${text}`;
  if (date === addDaysToKey(today, 1)) return `내일 ${text}`;
  return text;
}

// 오늘 수업 중 시작한 지 1시간이 넘은 것은 이미 끝난 수업으로 보고 뺍니다. (종료 시각을 몰라도 대략 맞춤)
function isUpcoming(r: MyReservation, today: string): boolean {
  if (r.classDate !== today) return r.classDate > today;
  return new Date(`${r.classDate}T${r.startTime}:00+09:00`).getTime() + 60 * 60 * 1000 > Date.now();
}

export default async function MyReservations() {
  await connection(); // 로그인 정보와 현재 시각은 요청할 때마다 다름
  const member = await getMemberIfSignedIn();
  if (!member || member.role !== "member" || !(await hasContentAccess(member.userId))) {
    return null;
  }

  const today = seoulTodayKey();
  let list: MyReservation[] = [];
  try {
    list = (await getMyReservations(today)).filter((r) => isUpcoming(r, today));
  } catch (error) {
    console.error("[home] 내 예약 조회 실패 (홈 화면은 그대로 표시)", error);
    return null;
  }
  if (list.length === 0) {
    // 예약이 없으면 안내 문구와 함께 수업 예약 화면으로 가는 버튼을 보여 줍니다.
    return (
      <section aria-label="내 예약" className="w-full border-t border-line pt-6">
        <p className="text-sm font-bold tracking-widest text-accent">MY CLASS</p>
        <h2 className="mt-1 text-xl font-black sm:text-2xl">내 예약</h2>
        <div className="mt-4 flex w-full max-w-xl flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-4 py-3">
          <p className="text-base text-muted">예약한 수업이 없습니다.</p>
          <Link href="/reserve" className="shrink-0 rounded-md bg-accent px-4 py-2 text-sm font-bold text-white hover:opacity-90">
            수업 예약하기
          </Link>
        </div>
      </section>
    );
  }

  const shown = list.slice(0, SHOW_MAX);
  const rest = list.length - shown.length;

  return (
    // 슬로건과 구분되도록 위에 얇은 선을 긋고, 아래 "오늘의 Program"과 같은 제목 모양(작은 영문 + 큰 제목)으로 맞춥니다.
    <section aria-label="내 예약" className="w-full border-t border-line pt-6">
      <p className="text-sm font-bold tracking-widest text-accent">MY CLASS</p>
      <h2 className="mt-1 text-xl font-black sm:text-2xl">내 예약</h2>

      <ul className="mt-4 w-full max-w-xl divide-y divide-line overflow-hidden rounded-lg border border-line">
        {shown.map((r) => (
          <li key={r.id}>
            {/* 줄 전체가 링크: 누르면 그 날짜의 수업 예약 화면으로 */}
            <Link
              href={`/reserve?date=${r.classDate}`}
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface"
            >
              <span className="min-w-0 truncate text-base">
                <span className={`font-bold ${r.classDate === today ? "text-accent" : ""}`}>{dayLabel(r.classDate, today)}</span>{" "}
                {r.startTime} {classLabelsKo[r.classType as keyof typeof classLabelsKo] ?? r.classType}
              </span>
              <span className="flex shrink-0 items-center gap-3 text-sm">
                {r.status === "waiting" ? (
                  <span className="rounded border border-line px-2 py-0.5 text-muted">대기</span>
                ) : (
                  <span className="rounded bg-accent px-2 py-0.5 font-bold text-white">예약</span>
                )}
                <span aria-hidden="true" className="text-lg text-muted">
                  ›
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {rest > 0 && (
        <Link href="/reserve" className="mt-2 inline-block text-sm font-bold text-muted hover:text-accent">
          외 {rest}건 · 수업 예약 보기 →
        </Link>
      )}
    </section>
  );
}
