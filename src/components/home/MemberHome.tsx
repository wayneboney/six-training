// 홈 화면의 "내 회원권" 카드와 "출석 현황" 카드. 로그인한 일반회원에게만 보입니다. (관리자, 로그인 전에는 아무것도 그리지 않음)
//   내 회원권: 회원권 이름, 남은 일수(D-N), 시작~종료 진행 막대
//   출석 현황: 이번 주 출석 횟수, 최근 3주의 요일별 출석 점, 연속 출석 주차
// 출석은 "출석한 날" 기준이라 하루에 수업을 여러 번 들어도 1회입니다.
import Link from "next/link";
import { connection } from "next/server";
import { getMyAttendanceDates } from "@/lib/attendance/repository";
import { getMemberIfSignedIn } from "@/lib/auth/member";
import { addDaysToKey, diffDays, parseDateKey, seoulTodayKey } from "@/lib/date";
import { getMyMembership, type MyMembership } from "@/lib/membership/repository";

const DAY_LABELS = ["월", "화", "수", "목", "금", "토"]; // 일요일은 휴무라서 뺍니다
const WEEK_LABELS = ["이번 주", "지난주", "2주 전"];

// 그 날짜가 속한 주의 월요일
function mondayOf(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const dow = new Date(year, month, day).getDay(); // 0=일 ... 6=토
  return addDaysToKey(dateKey, -((dow + 6) % 7));
}

// "YYYY-MM-DD" → "26.11.26"
function shortDate(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  return `${String(year).slice(2)}.${String(month + 1).padStart(2, "0")}.${String(day).padStart(2, "0")}`;
}

function MembershipCard({ membership, today }: { membership: MyMembership | null; today: string }) {
  if (!membership) {
    return (
      <div className="rounded-lg border border-line p-5">
        <p className="text-sm font-bold text-muted">내 회원권</p>
        <p className="mt-3 text-base">이용 중인 회원권이 없습니다.</p>
        <Link href="/me" className="mt-3 inline-block text-sm font-bold text-accent underline">
          내 정보에서 확인하기
        </Link>
      </div>
    );
  }

  const total = Math.max(1, diffDays(membership.startDate, membership.endDate) + 1); // 시작일~종료일 전체 일수
  const elapsed = Math.min(total, Math.max(0, diffDays(membership.startDate, today) + 1)); // 지금까지 지난 일수
  const percent = Math.round((elapsed / total) * 100);
  const notStarted = membership.startDate > today;

  return (
    <Link href="/me" className="block rounded-lg border border-line p-5 hover:bg-surface">
      <p className="text-sm font-bold text-muted">내 회원권</p>
      <div className="mt-2 flex items-end justify-between gap-3">
        <p className="min-w-0 truncate text-lg font-black">{membership.planName}</p>
        <p className="shrink-0 text-2xl font-black text-accent">
          {notStarted ? `${membership.startsInDays ?? diffDays(today, membership.startDate)}일 후 시작` : `D-${membership.daysLeft ?? diffDays(today, membership.endDate)}`}
        </p>
      </div>
      {membership.holdingUntil && (
        <p className="mt-1 text-sm font-bold text-accent">홀딩 중 · {shortDate(membership.holdingUntil)}까지</p>
      )}
      {/* 시작일 ~ 종료일 진행 막대 */}
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-sm text-muted">
        <span>{shortDate(membership.startDate)}</span>
        <span>{shortDate(membership.endDate)}</span>
      </div>
    </Link>
  );
}

function AttendanceCard({ dates, today }: { dates: string[]; today: string }) {
  const attended = new Set(dates);
  const thisMonday = mondayOf(today);

  // 한 주(월~일) 안에 출석한 날 수
  const countOfWeek = (monday: string): number => {
    let n = 0;
    for (let i = 0; i < 7; i++) {
      if (attended.has(addDaysToKey(monday, i))) n++;
    }
    return n;
  };

  // 연속 출석 주차: 이번 주부터 거꾸로 세어서 주마다 출석이 1번 이상이면 이어집니다.
  // 이번 주에 아직 출석이 없어도 끊긴 것으로 보지 않고(주가 끝나지 않았으므로) 지난주부터 셉니다.
  let streak = 0;
  for (let w = 0; w < 200; w++) {
    const has = countOfWeek(addDaysToKey(thisMonday, -7 * w)) > 0;
    if (has) {
      streak++;
    } else if (w > 0) {
      break;
    }
  }

  const weeks = WEEK_LABELS.map((label, w) => {
    const monday = addDaysToKey(thisMonday, -7 * w);
    return {
      label,
      days: DAY_LABELS.map((_, i) => ({ date: addDaysToKey(monday, i), on: attended.has(addDaysToKey(monday, i)) })),
      count: countOfWeek(monday),
    };
  });

  return (
    <div className="rounded-lg border border-line p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-muted">출석 현황</p>
          <p className="mt-2 text-lg font-black">
            이번 주 <span className="text-accent">{weeks[0].count}회</span>
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold text-muted">연속 출석</p>
          <p className="mt-2 text-lg font-black">{streak}주</p>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {/* 요일 머리글 */}
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="w-12 shrink-0" />
          <div className="grid flex-1 grid-cols-6 text-center">
            {DAY_LABELS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <span className="w-5 shrink-0" />
        </div>
        {weeks.map((week) => (
          <div key={week.label} className="flex items-center gap-3">
            <span className="w-12 shrink-0 text-xs text-muted">{week.label}</span>
            <div className="grid flex-1 grid-cols-6 place-items-center rounded-full bg-surface py-2">
              {week.days.map((day) => (
                <span
                  key={day.date}
                  title={day.on ? `${day.date} 출석` : day.date}
                  className={`h-2.5 w-2.5 rounded-full ${day.on ? "bg-accent" : day.date > today ? "bg-line/50" : "bg-line"}`}
                />
              ))}
            </div>
            {/* 그 주에 출석이 있으면 체크 표시 */}
            <span
              aria-label={week.count > 0 ? `${week.label} 출석 ${week.count}회` : `${week.label} 출석 없음`}
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${week.count > 0 ? "bg-accent text-white" : "border border-line text-transparent"}`}
            >
              ✓
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">하루에 수업을 여러 번 들어도 출석은 1회로 셉니다.</p>
    </div>
  );
}

export default async function MemberHome() {
  await connection(); // 로그인 정보와 오늘 날짜는 요청할 때마다 다름
  const member = await getMemberIfSignedIn();
  if (!member || member.role !== "member") {
    return null;
  }

  const today = seoulTodayKey();
  const [membership, dates] = await Promise.all([getMyMembership(member.userId), getMyAttendanceDates(500)]);

  return (
    <section aria-label="내 현황" className="border-t border-line">
      <div className="mx-auto max-w-5xl px-4 py-10">
        <p className="text-sm font-bold tracking-widest text-accent">MY SIX</p>
        <h2 className="mt-1 text-xl font-black sm:text-2xl">{member.name}님의 현황</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <MembershipCard membership={membership} today={today} />
          <AttendanceCard dates={dates} today={today} />
        </div>
      </div>
    </section>
  );
}
