/* ==========================================================================
   프리미엄 알람, 타이머, 스톱워치 통합 비즈니스 로직 (app.js)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    // DOM 요소 캐싱
    const dom = {
        // 시계
        currentDate: document.getElementById('current-date'),
        currentTime: document.getElementById('current-time'),
        currentSeconds: document.getElementById('current-seconds'),
        currentPeriod: document.getElementById('current-period'),
        btnNotificationAuth: document.getElementById('btn-notification-auth'),

        // 탭
        tabBtns: document.querySelectorAll('.tab-btn'),
        tabContents: document.querySelectorAll('.tab-content'),

        // 알람 설정
        alarmForm: document.getElementById('alarm-form'),
        alarmTime: document.getElementById('alarm-time'),
        alarmSound: document.getElementById('alarm-sound'),
        alarmLabel: document.getElementById('alarm-label'),
        weekdayChips: document.querySelectorAll('.weekday-selector input'),
        alarmList: document.getElementById('alarm-list'),

        // 타이머
        timerDisplay: document.getElementById('timer-display'),
        timerProgress: document.getElementById('timer-progress'),
        timerPresetBtns: document.querySelectorAll('.btn-preset'),
        timerInputMin: document.getElementById('timer-input-min'),
        timerInputSec: document.getElementById('timer-input-sec'),
        btnTimerStart: document.getElementById('btn-timer-start'),
        btnTimerPause: document.getElementById('btn-timer-pause'),
        btnTimerReset: document.getElementById('btn-timer-reset'),
        timerInputsContainer: document.getElementById('timer-inputs'),

        // 스톱워치
        swTimeMain: document.getElementById('sw-time-main'),
        swTimeMs: document.getElementById('sw-time-ms'),
        btnSwStart: document.getElementById('btn-sw-start'),
        btnSwLap: document.getElementById('btn-sw-lap'),
        btnSwReset: document.getElementById('btn-sw-reset'),
        swLaps: document.getElementById('sw-laps'),

        // 알람 울림 팝업 오버레이
        alarmOverlay: document.getElementById('alarm-overlay'),
        ringingTitle: document.getElementById('ringing-title'),
        ringingLabel: document.getElementById('ringing-label'),
        btnAlarmSnooze: document.getElementById('btn-alarm-snooze'),
        btnAlarmDismiss: document.getElementById('btn-alarm-dismiss')
    };

    // 상태 변수 정의
    let alarms = JSON.parse(localStorage.getItem('alarms')) || [];
    let lastCheckedMinute = -1; // 동일 분의 중복 트리거 방지 가드

    // Web Audio API 오디오 컨텍스트 관리
    let audioCtx = null;
    let audioIntervalId = null;

    // 타이머 상태 변수
    let timerIntervalId = null;
    let timerTotalSeconds = 0;
    let timerRemainingSeconds = 0;
    let timerIsPaused = false;
    const ringRadius = 98;
    const ringCircumference = 2 * Math.PI * ringRadius;

    // 스톱워치 상태 변수
    let swIntervalId = null;
    let swStartTime = 0;
    let swElapsedTime = 0;
    let swLapsData = [];

    // 활성 상태의 알람 트리거 정보 저장
    let activeTriggeredAlarm = null;

    // 타이머 서클 초기화
    if (dom.timerProgress) {
        dom.timerProgress.style.strokeDasharray = `${ringCircumference} ${ringCircumference}`;
        dom.timerProgress.style.strokeDashoffset = ringCircumference;
    }

    /* ==========================================================================
       1. 알림 권한 및 실시간 시계 로직
       ========================================================================== */

    // 알림 권한 갱신용 헬퍼 함수
    function updateNotificationAuthUI() {
        if (!('Notification' in window)) {
            dom.btnNotificationAuth.style.display = 'none';
            return;
        }

        if (Notification.permission === 'granted') {
            dom.btnNotificationAuth.classList.add('authorized');
            dom.btnNotificationAuth.querySelector('span').textContent = '시스템 알림 연동됨';
            dom.btnNotificationAuth.disabled = true;
        } else if (Notification.permission === 'denied') {
            dom.btnNotificationAuth.classList.remove('authorized');
            dom.btnNotificationAuth.querySelector('span').textContent = '알림 거부됨 (설정 변경 필요)';
            dom.btnNotificationAuth.disabled = false;
        } else {
            dom.btnNotificationAuth.classList.remove('authorized');
            dom.btnNotificationAuth.querySelector('span').textContent = '알림 권한 허용하기';
            dom.btnNotificationAuth.disabled = false;
        }
    }

    // 알림 권한 요청 이벤트 핸들러
    dom.btnNotificationAuth.addEventListener('click', () => {
        if ('Notification' in window) {
            Notification.requestPermission().then(() => {
                updateNotificationAuthUI();
            });
        }
    });

    updateNotificationAuthUI();

    // 디지털 시계 실시간 갱신 루프
    function updateDigitalClock() {
        const now = new Date();
        
        // 날짜 갱신
        const dateOptions = { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' };
        dom.currentDate.textContent = now.toLocaleDateString('ko-KR', dateOptions);

        // 시, 분, 초, AM/PM 계산
        let hours = now.getHours();
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        const period = hours >= 12 ? 'PM' : 'AM';
        
        hours = hours % 12;
        hours = hours ? hours : 12; // 0시는 12시로 표기
        const hoursStr = String(hours).padStart(2, '0');

        dom.currentTime.textContent = `${hoursStr}:${minutes}`;
        dom.currentSeconds.textContent = seconds;
        dom.currentPeriod.textContent = period;

        // 매 분마다 등록된 알람 체크
        const currentMinute = now.getMinutes();
        if (currentMinute !== lastCheckedMinute) {
            checkActiveAlarms(now);
            lastCheckedMinute = currentMinute;
        }
    }

    setInterval(updateDigitalClock, 1000);
    updateDigitalClock();

    /* ==========================================================================
       2. 탭 전환 제어 로직
       ========================================================================== */
    dom.tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');

            // 탭 버튼 활성화 변경
            dom.tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // 탭 컨텐츠 활성화 변경
            dom.tabContents.forEach(content => {
                content.classList.remove('active');
                if (content.id === `tab-${targetTab}`) {
                    content.classList.add('active');
                }
            });
        });
    });

    /* ==========================================================================
       3. Web Audio API 신디사이저 사운드 합성기
       ========================================================================== */
    function initAudioContext() {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    }

    // 신디사이저 알람음 재생
    function playAlarmSound(type) {
        initAudioContext();
        stopAlarmSound(); // 혹시 기존에 재생 중이던 오디오가 있다면 강제 중단

        const playTone = () => {
            if (!audioCtx || audioCtx.state === 'suspended') return;
            const now = audioCtx.currentTime;

            if (type === 'chime') {
                // 은은한 실로폰 차임벨 사운드 합성
                const freqs = [523.25, 659.25, 783.99, 987.77]; // C5, E5, G5, B5 아르페지오 코드음
                freqs.forEach((f, idx) => {
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();

                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(f, now + idx * 0.15);

                    gain.gain.setValueAtTime(0, now + idx * 0.15);
                    gain.gain.linearRampToValueAtTime(0.2, now + idx * 0.15 + 0.05);
                    gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.15 + 1.8);

                    osc.connect(gain);
                    gain.connect(audioCtx.destination);

                    osc.start(now + idx * 0.15);
                    osc.stop(now + idx * 0.15 + 2.0);
                });
            } else if (type === 'digital') {
                // 디지털 비프음 주기적 펄스
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();

                osc.type = 'square';
                osc.frequency.setValueAtTime(880, now); // 880Hz 고주파 비프

                gain.gain.setValueAtTime(0, now);
                gain.gain.linearRampToValueAtTime(0.25, now + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

                osc.connect(gain);
                gain.connect(audioCtx.destination);

                osc.start(now);
                osc.stop(now + 0.3);
            } else if (type === 'synthesizer') {
                // 우주적 신디사이저 앰비언트음
                const osc1 = audioCtx.createOscillator();
                const osc2 = audioCtx.createOscillator();
                const filter = audioCtx.createBiquadFilter();
                const gain = audioCtx.createGain();

                osc1.type = 'sawtooth';
                osc1.frequency.setValueAtTime(110, now); // A2 기음
                osc1.detune.setValueAtTime(-10, now);

                osc2.type = 'sine';
                osc2.frequency.setValueAtTime(220, now); // A3 옥타브 배음
                osc2.detune.setValueAtTime(10, now);

                filter.type = 'lowpass';
                filter.frequency.setValueAtTime(150, now);
                filter.frequency.exponentialRampToValueAtTime(1800, now + 0.6);
                filter.frequency.exponentialRampToValueAtTime(150, now + 1.8);

                gain.gain.setValueAtTime(0, now);
                gain.gain.linearRampToValueAtTime(0.3, now + 0.4);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

                osc1.connect(filter);
                osc2.connect(filter);
                filter.connect(gain);
                gain.connect(audioCtx.destination);

                osc1.start(now);
                osc2.start(now);
                osc1.stop(now + 2.0);
                osc2.stop(now + 2.0);
            }
        };

        // 소리를 일정 간격으로 반복 출력되도록 인터벌 타이머 기동
        let intervalTime = 2200;
        if (type === 'digital') intervalTime = 600;
        if (type === 'chime') intervalTime = 2500;

        playTone();
        audioIntervalId = setInterval(playTone, intervalTime);
    }

    // 신디사이저 재생 중단
    function stopAlarmSound() {
        if (audioIntervalId) {
            clearInterval(audioIntervalId);
            audioIntervalId = null;
        }
    }

    /* ==========================================================================
       4. 알람 비즈니스 제어 로직
       ========================================================================== */

    // 로컬 스토리지 데이터 저장
    function saveAlarms() {
        localStorage.setItem('alarms', JSON.stringify(alarms));
        renderAlarms();
    }

    // 요일 한글 변환 매핑
    const daysMap = {
        0: '일', 1: '월', 2: '화', 3: '수', 4: '목', 5: '금', 6: '토'
    };

    // 알람 목록 렌더링
    function renderAlarms() {
        dom.alarmList.innerHTML = '';

        if (alarms.length === 0) {
            dom.alarmList.innerHTML = `
                <div class="alarm-list-placeholder">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="placeholder-icon">
                        <circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>
                    </svg>
                    <p>등록된 알람이 없습니다.</p>
                </div>
            `;
            return;
        }

        // 시간순으로 알람 정렬
        alarms.sort((a, b) => a.time.localeCompare(b.time));

        alarms.forEach(alarm => {
            const [hour, min] = alarm.time.split(':');
            const hourNum = parseInt(hour);
            const period = hourNum >= 12 ? 'PM' : 'AM';
            const displayHour = hourNum % 12 === 0 ? 12 : hourNum % 12;
            const displayTime = `${String(displayHour).padStart(2, '0')}:${min}`;

            // 반복 요일 문자열 포매팅
            let repeatText = '단발성';
            if (alarm.days && alarm.days.length > 0) {
                if (alarm.days.length === 7) {
                    repeatText = '매일';
                } else if (alarm.days.length === 5 && !alarm.days.includes(0) && !alarm.days.includes(6)) {
                    repeatText = '평일';
                } else if (alarm.days.length === 2 && alarm.days.includes(0) && alarm.days.includes(6)) {
                    repeatText = '주말';
                } else {
                    repeatText = alarm.days.map(d => daysMap[d]).join(', ');
                }
            }

            const alarmItem = document.createElement('div');
            alarmItem.className = `alarm-item ${alarm.active ? '' : 'disabled'}`;
            alarmItem.innerHTML = `
                <div class="alarm-item-left">
                    <div class="alarm-item-time-wrapper">
                        <span class="alarm-item-time">${displayTime}</span>
                        <span class="alarm-item-period">${period}</span>
                    </div>
                    <div class="alarm-item-info">
                        ${alarm.label ? `<span class="alarm-item-label">${alarm.label}</span> • ` : ''}
                        <span class="alarm-item-days">${repeatText}</span>
                    </div>
                </div>
                <div class="alarm-item-right">
                    <label class="switch">
                        <input type="checkbox" class="toggle-alarm-status" data-id="${alarm.id}" ${alarm.active ? 'checked' : ''}>
                        <span class="slider"></span>
                    </label>
                    <button class="btn-delete delete-alarm-btn" data-id="${alarm.id}">
                        <svg viewBox="0 0 24 24" fill="none" class="icon-trash" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                        </svg>
                    </button>
                </div>
            `;
            dom.alarmList.appendChild(alarmItem);
        });

        // 렌더링된 토글 및 삭제 버튼의 이벤트 위임식 바인딩
        document.querySelectorAll('.toggle-alarm-status').forEach(input => {
            input.addEventListener('change', (e) => {
                const alarmId = parseFloat(e.target.getAttribute('data-id'));
                const alarm = alarms.find(a => a.id === alarmId);
                if (alarm) {
                    alarm.active = e.target.checked;
                    saveAlarms();
                }
            });
        });

        document.querySelectorAll('.delete-alarm-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const targetBtn = e.target.closest('.delete-alarm-btn');
                const alarmId = parseFloat(targetBtn.getAttribute('data-id'));
                alarms = alarms.filter(a => a.id !== alarmId);
                saveAlarms();
            });
        });
    }

    // 알람 등록 폼 제출 이벤트 핸들러
    dom.alarmForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const timeVal = dom.alarmTime.value;
        const soundVal = dom.alarmSound.value;
        const labelVal = dom.alarmLabel.value.trim();

        // 선택된 요일 파싱
        const selectedDays = [];
        dom.weekdayChips.forEach(chip => {
            if (chip.checked) {
                selectedDays.push(parseInt(chip.value));
            }
        });

        const newAlarm = {
            id: Date.now(),
            time: timeVal,
            sound: soundVal,
            label: labelVal || '기상 및 일정 안내',
            days: selectedDays,
            active: true
        };

        alarms.push(newAlarm);
        saveAlarms();

        // 입력 폼 필드 초기화
        dom.alarmForm.reset();
    });

    // 매 분 단위로 알람 트리거링 대상 체크
    function checkActiveAlarms(now) {
        const currentHours = String(now.getHours()).padStart(2, '0');
        const currentMinutes = String(now.getMinutes()).padStart(2, '0');
        const currentTimeString = `${currentHours}:${currentMinutes}`;
        const currentDay = now.getDay();

        alarms.forEach(alarm => {
            if (!alarm.active) return;

            // 시간 일치 여부 확인
            if (alarm.time === currentTimeString) {
                // 요일 반복 설정 시 현재 요일 포함 여부 확인
                if (alarm.days && alarm.days.length > 0) {
                    if (!alarm.days.includes(currentDay)) {
                        return; // 오늘 울려야 할 요일이 아님
                    }
                }

                // 조건 만족 시 알람 구동
                triggerAlarm(alarm);
            }
        });
    }

    // 알람 작동(오버레이 팝업 표출 및 사운드 발생)
    function triggerAlarm(alarm) {
        activeTriggeredAlarm = alarm;

        // 알람 화면 텍스트 설정
        dom.ringingTitle.textContent = alarm.label || '알람 울림';
        dom.ringingLabel.textContent = `${alarm.time} 설정된 알람이 울리고 있습니다.`;
        
        // 팝업 오버레이 액티브 활성화
        dom.alarmOverlay.classList.add('active');

        // 신디사이저 재생
        playAlarmSound(alarm.sound);

        // Windows OS 시스템 푸시 알림 트리거
        if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(`[Anti-Gravity] ${alarm.label || '알람 울림'}`, {
                body: `${alarm.time}에 약속된 일정 알람입니다.`,
                icon: 'favicon.ico',
                tag: 'anti-gravity-alarm',
                requireInteraction: true // 사용자가 닫기 전까지 떠 있도록 보장
            });
        }

        // 반복 설정이 없는 1회성 단발 알람은 울린 후 자동 비활성화
        if (!alarm.days || alarm.days.length === 0) {
            alarm.active = false;
            saveAlarms();
        }
    }

    // 알람 해제(Dismiss) 처리
    dom.btnAlarmDismiss.addEventListener('click', () => {
        dom.alarmOverlay.classList.remove('active');
        stopAlarmSound();
        activeTriggeredAlarm = null;
    });

    // 스누즈(Snooze) 처리 (5분 뒤 다시 재생)
    dom.btnAlarmSnooze.addEventListener('click', () => {
        if (!activeTriggeredAlarm) return;

        const currentAlarmCopy = { ...activeTriggeredAlarm };
        dom.alarmOverlay.classList.remove('active');
        stopAlarmSound();

        // 5분 후 구동될 임시 알람 시간 연산
        const now = new Date();
        const snoozeTime = new Date(now.getTime() + 5 * 60 * 1000);
        const snoozeHH = String(snoozeTime.getHours()).padStart(2, '0');
        const snoozeMM = String(snoozeTime.getMinutes()).padStart(2, '0');

        const snoozeAlarm = {
            id: Date.now() + 999, // 고유 임시 ID 생성
            time: `${snoozeHH}:${snoozeMM}`,
            sound: currentAlarmCopy.sound,
            label: `${currentAlarmCopy.label} (5분 재알림)`,
            days: [], // 요일 반복 없음
            active: true
        };

        alarms.push(snoozeAlarm);
        saveAlarms();

        activeTriggeredAlarm = null;
    });

    // 초기 알람 렌더링 호출
    renderAlarms();

    /* ==========================================================================
       5. 타이머(Timer) 구현 로직
       ========================================================================== */
    function updateTimerDisplay(totalSec) {
        const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
        const secs = String(totalSec % 60).padStart(2, '0');
        dom.timerDisplay.textContent = `${mins}:${secs}`;
    }

    // SVG 프로그레스 서클 오프셋 업데이트
    function setTimerProgress(percent) {
        const offset = ringCircumference - (percent / 100) * ringCircumference;
        dom.timerProgress.style.strokeDashoffset = offset;
    }

    // 프리셋 단축 버튼 핸들러
    dom.timerPresetBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const sec = parseInt(btn.getAttribute('data-seconds'));
            dom.timerInputMin.value = Math.floor(sec / 60);
            dom.timerInputSec.value = sec % 60;
            resetTimer();
        });
    });

    // 타이머 시작 함수
    function startTimer() {
        initAudioContext();
        if (timerIntervalId) return;

        if (!timerIsPaused) {
            const mins = parseInt(dom.timerInputMin.value) || 0;
            const secs = parseInt(dom.timerInputSec.value) || 0;
            timerTotalSeconds = (mins * 60) + secs;
            timerRemainingSeconds = timerTotalSeconds;
        }

        if (timerRemainingSeconds <= 0) return;

        // UI 상태 업데이트
        timerIsPaused = false;
        dom.timerInputsContainer.style.display = 'none';
        dom.btnTimerStart.disabled = true;
        dom.btnTimerPause.disabled = false;
        dom.btnTimerReset.disabled = false;

        timerIntervalId = setInterval(() => {
            timerRemainingSeconds--;
            updateTimerDisplay(timerRemainingSeconds);

            // 퍼센트 계산 및 원형 프로그레스 링 렌더링
            const percent = (timerRemainingSeconds / timerTotalSeconds) * 100;
            setTimerProgress(percent);

            // 타이머 완료 시
            if (timerRemainingSeconds <= 0) {
                clearInterval(timerIntervalId);
                timerIntervalId = null;

                // 타이머 완결음 합성 호출 (synthesizer 모드로 재생)
                triggerTimerCompletion();
            }
        }, 1000);
    }

    // 타이머 완료 시 실행되는 함수
    function triggerTimerCompletion() {
        dom.timerDisplay.textContent = "완료";
        setTimerProgress(0);

        dom.ringingTitle.textContent = "타이머 시간 완료";
        dom.ringingLabel.textContent = "설정한 타이머가 종료되었습니다.";
        dom.alarmOverlay.classList.add('active');

        // 차임 사운드로 재생 기동
        playAlarmSound('chime');

        // Windows 알림창 전송
        if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('[Anti-Gravity] 타이머 완료', {
                body: '약속된 타이머 시간이 완료되었습니다.',
                tag: 'anti-gravity-timer'
            });
        }

        resetTimer();
    }

    // 타이머 일시정지 함수
    function pauseTimer() {
        if (!timerIntervalId) return;
        clearInterval(timerIntervalId);
        timerIntervalId = null;
        timerIsPaused = true;

        dom.btnTimerStart.disabled = false;
        dom.btnTimerPause.disabled = true;
    }

    // 타이머 초기화 함수
    function resetTimer() {
        if (timerIntervalId) {
            clearInterval(timerIntervalId);
            timerIntervalId = null;
        }
        timerIsPaused = false;
        timerRemainingSeconds = 0;
        timerTotalSeconds = 0;

        const mins = parseInt(dom.timerInputMin.value) || 0;
        const secs = parseInt(dom.timerInputSec.value) || 0;
        updateTimerDisplay((mins * 60) + secs);
        setTimerProgress(100);

        dom.timerInputsContainer.style.display = 'flex';
        dom.btnTimerStart.disabled = false;
        dom.btnTimerPause.disabled = true;
        dom.btnTimerReset.disabled = true;
    }

    dom.btnTimerStart.addEventListener('click', startTimer);
    dom.btnTimerPause.addEventListener('click', pauseTimer);
    dom.btnTimerReset.addEventListener('click', resetTimer);

    /* ==========================================================================
       6. 스톱워치(Stopwatch) 구현 로직
       ========================================================================== */
    function formatStopwatchTime(timeMs) {
        const totalSec = Math.floor(timeMs / 1000);
        const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
        const secs = String(totalSec % 60).padStart(2, '0');
        const ms = String(Math.floor((timeMs % 1000) / 10)).padStart(2, '0');
        return { main: `${mins}:${secs}`, ms: `.${ms}` };
    }

    function updateStopwatchDisplay() {
        const timeObj = formatStopwatchTime(swElapsedTime);
        dom.swTimeMain.textContent = timeObj.main;
        dom.swTimeMs.textContent = timeObj.ms;
    }

    // 스톱워치 기동
    dom.btnSwStart.addEventListener('click', () => {
        initAudioContext();
        if (swIntervalId) {
            // 현재 작동 중 -> 일시정지 상태로 변경
            clearInterval(swIntervalId);
            swIntervalId = null;
            dom.btnSwStart.textContent = '재개';
            dom.btnSwStart.className = 'btn-success';
            dom.btnSwLap.disabled = true;
        } else {
            // 정지 상태 -> 작동 시작
            swStartTime = Date.now() - swElapsedTime;
            swIntervalId = setInterval(() => {
                swElapsedTime = Date.now() - swStartTime;
                updateStopwatchDisplay();
            }, 10);

            dom.btnSwStart.textContent = '일시정지';
            dom.btnSwStart.className = 'btn-warning';
            dom.btnSwLap.disabled = false;
            dom.btnSwReset.disabled = false;
        }
    });

    // 랩 타임 추가
    dom.btnSwLap.addEventListener('click', () => {
        const currentLapTime = swElapsedTime;
        const lapNumber = swLapsData.length + 1;
        
        swLapsData.push(currentLapTime);

        // 랩 레이아웃 갱신
        if (swLapsData.length === 1) {
            dom.swLaps.innerHTML = '';
        }

        const formatted = formatStopwatchTime(currentLapTime);
        const lapItem = document.createElement('div');
        lapItem.className = 'lap-item';
        lapItem.innerHTML = `
            <span class="lap-number">LAP ${lapNumber}</span>
            <span class="lap-time">${formatted.main}${formatted.ms}</span>
        `;
        dom.swLaps.insertBefore(lapItem, dom.swLaps.firstChild); // 최신 랩이 상단에 배치
    });

    // 스톱워치 리셋
    dom.btnSwReset.addEventListener('click', () => {
        if (swIntervalId) {
            clearInterval(swIntervalId);
            swIntervalId = null;
        }

        swElapsedTime = 0;
        swLapsData = [];
        updateStopwatchDisplay();

        dom.btnSwStart.textContent = '시작';
        dom.btnSwStart.className = 'btn-success';
        dom.btnSwLap.disabled = true;
        dom.btnSwReset.disabled = true;

        dom.swLaps.innerHTML = '<div class="laps-placeholder">기록된 랩 타임이 없습니다.</div>';
    });
});
