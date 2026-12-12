document.addEventListener("DOMContentLoaded", () => {
  if (typeof QUIZ_DATA === "undefined" || !Array.isArray(QUIZ_DATA) || QUIZ_DATA.length === 0) {
    alert("Không tìm thấy dữ liệu câu hỏi trong file data.js! Vui lòng kiểm tra lại.");
    return;
  }

  // Trạng thái cấu hình
  let selectedPart = "all";
  let selectedChapters = new Set();
  let quizMode = "practice"; // "practice" | "exam"

  // Trạng thái bài đang làm
  let activeQuestions = [];
  let userAnswers = [];
  let currentIndex = 0;
  let timerInterval = null;
  let secondsElapsed = 0;
  let secondsRemaining = 0;
  let isSubmitted = false;

  // DOM Elements
  const setupScreen = document.getElementById("setup-screen");
  const quizScreen = document.getElementById("quiz-screen");
  const resultScreen = document.getElementById("result-screen");
  const btnHome = document.getElementById("btn-home");
  const defaultPageTitle = document.title;

  function updatePageTitle() {
    const [selectedChapter] = selectedChapters;
    const isOnlyChapterTwoPartOne = selectedChapters.size === 1 &&
      (selectedChapter === "Nội dung ôn tập Chương 2-I (GKI)" ||
        selectedChapter === "Bài tập trắc nghiệm Chương 2-I (CKI)");
    const isTakingQuiz = !quizScreen.classList.contains("hidden") &&
      resultScreen.classList.contains("hidden");

    document.title = isTakingQuiz && isOnlyChapterTwoPartOne
      ? "Dung xinh hihi"
      : defaultPageTitle;
  }

  const partTabs = document.querySelectorAll(".part-tab");
  const fileListEl = document.getElementById("file-list");
  const selectedFilesCountEl = document.getElementById("selected-files-count");
  const availableQuestionsCountEl = document.getElementById("available-questions-count");

  const modeRadios = document.querySelectorAll('input[name="quiz-mode"]');
  const examOptionsEl = document.getElementById("exam-options");
  const examCountInput = document.getElementById("exam-question-count");
  const quickCountBtns = document.querySelectorAll(".quick-btn");
  const estimatedTimeEl = document.getElementById("estimated-time");
  const setupErrorEl = document.getElementById("setup-error");

  // Cập nhật số lượng tổng ở các tab GKI / CKI
  document.getElementById("count-all").textContent = QUIZ_DATA.length;
  document.getElementById("count-gki").textContent = QUIZ_DATA.filter(q => q.part === "gki").length;
  document.getElementById("count-cki").textContent = QUIZ_DATA.filter(q => q.part === "cki").length;

  // Lấy danh sách file (chapter) theo học phần
  function getChaptersByPart(part) {
    const filtered = part === "all" ? QUIZ_DATA : QUIZ_DATA.filter(q => q.part === part);
    const map = new Map();
    filtered.forEach(q => {
      const ch = q.chapter || "Chưa phân loại";
      map.set(ch, (map.get(ch) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }

  // Render danh sách file ôn tập
  function renderFileList(selectAllDefault = true) {
    const chapters = getChaptersByPart(selectedPart);
    if (selectAllDefault) {
      selectedChapters = new Set(chapters.map(c => c.name));
    }

    fileListEl.innerHTML = "";
    chapters.forEach(ch => {
      const item = document.createElement("div");
      item.className = "file-item";

      const isChecked = selectedChapters.has(ch.name);
      item.innerHTML = `
        <label class="file-item-left">
          <input type="checkbox" value="${escapeHtml(ch.name)}" ${isChecked ? "checked" : ""} />
          <span class="file-name">${escapeHtml(ch.name)}</span>
        </label>
        <div class="file-item-right">
          <span class="file-count-badge">${ch.count} câu</span>
          <button type="button" class="btn-only-file">Chỉ chọn file này</button>
        </div>
      `;

      const checkbox = item.querySelector('input[type="checkbox"]');
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          selectedChapters.add(ch.name);
        } else {
          selectedChapters.delete(ch.name);
        }
        updateSelectionSummary();
      });

      const btnOnly = item.querySelector(".btn-only-file");
      btnOnly.addEventListener("click", () => {
        selectedChapters = new Set([ch.name]);
        renderFileList(false);
        updateSelectionSummary();
      });

      fileListEl.appendChild(item);
    });

    updateSelectionSummary();
  }

  function getPoolQuestions() {
    return QUIZ_DATA.filter(q => {
      const matchPart = selectedPart === "all" || q.part === selectedPart;
      const matchChapter = selectedChapters.has(q.chapter || "Chưa phân loại");
      return matchPart && matchChapter;
    });
  }

  function updateSelectionSummary() {
    const pool = getPoolQuestions();
    selectedFilesCountEl.textContent = selectedChapters.size;
    availableQuestionsCountEl.textContent = pool.length;

    if (pool.length >= 20) {
      examCountInput.max = pool.length;
      if (parseInt(examCountInput.value, 10) > pool.length) {
        examCountInput.value = pool.length;
      }
    }
    updateEstimatedTime();
    hideError();
  }

  function updateEstimatedTime() {
    const count = Math.max(20, parseInt(examCountInput.value, 10) || 20);
    // 0.75 phút/câu (tương đương 45 giây/câu, VD: 20 câu = 15 phút, 40 câu = 30 phút)
    estimatedTimeEl.textContent = Math.ceil(count * 0.75);
  }

  function showError(msg) {
    setupErrorEl.textContent = msg;
    setupErrorEl.classList.remove("hidden");
  }

  function hideError() {
    setupErrorEl.classList.add("hidden");
  }

  // Sự kiện chọn tab học phần
  partTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      partTabs.forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      selectedPart = tab.dataset.part;
      renderFileList(true);
    });
  });

  // Chọn tất cả / Bỏ chọn hết file
  document.getElementById("btn-select-all-files").addEventListener("click", () => {
    renderFileList(true);
  });

  document.getElementById("btn-clear-files").addEventListener("click", () => {
    selectedChapters.clear();
    renderFileList(false);
  });

  // Chuyển chế độ Ôn tập / Thi thử
  modeRadios.forEach(radio => {
    radio.addEventListener("change", () => {
      quizMode = radio.value;
      document.getElementById("mode-card-practice").classList.toggle("active", quizMode === "practice");
      document.getElementById("mode-card-exam").classList.toggle("active", quizMode === "exam");
      examOptionsEl.classList.toggle("hidden", quizMode !== "exam");
      hideError();
    });
  });

  // Nút chọn nhanh số câu thi thử
  quickCountBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      quickCountBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      examCountInput.value = btn.dataset.count;
      updateEstimatedTime();
      hideError();
    });
  });

  examCountInput.addEventListener("input", () => {
    quickCountBtns.forEach(b => {
      b.classList.toggle("active", b.dataset.count === examCountInput.value);
    });
    updateEstimatedTime();
    hideError();
  });

  // Hàm trộn mảng Fisher-Yates
  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // Chuẩn bị danh sách câu hỏi có thể trộn đáp án
  function prepareQuestions(rawList, shuffleQs, shuffleOpts) {
    let list = shuffleQs ? shuffleArray(rawList) : [...rawList];
    return list.map(q => {
      const indexedOptions = q.options.map((text, idx) => ({
        text,
        isCorrect: idx === q.answer
      }));
      const finalOptions = shuffleOpts ? shuffleArray(indexedOptions) : indexedOptions;
      return {
        ...q,
        displayOptions: finalOptions.map(o => o.text),
        displayAnswer: finalOptions.findIndex(o => o.isCorrect)
      };
    });
  }

  // Bắt đầu làm bài
  document.getElementById("btn-start").addEventListener("click", () => {
    const pool = getPoolQuestions();

    if (selectedChapters.size === 0 || pool.length === 0) {
      showError("Vui lòng chọn ít nhất 1 file tài liệu ôn tập!");
      return;
    }

    const shuffleQs = document.getElementById("opt-shuffle-questions").checked;
    const shuffleOpts = document.getElementById("opt-shuffle-options").checked;

    if (quizMode === "exam") {
      if (pool.length < 20) {
        showError(`Các file đã chọn hiện chỉ có ${pool.length} câu. Cần tối thiểu 20 câu để tạo đề thi thử, vui lòng chọn thêm file ôn tập!`);
        return;
      }

      const desiredCount = parseInt(examCountInput.value, 10);
      if (isNaN(desiredCount) || desiredCount < 20) {
        showError("Số câu thi thử tối thiểu phải là 20 câu!");
        examCountInput.value = 20;
        updateEstimatedTime();
        return;
      }

      if (desiredCount > pool.length) {
        showError(`Các file đã chọn chỉ có tối đa ${pool.length} câu. Vui lòng nhập số câu ≤ ${pool.length} hoặc chọn thêm file!`);
        return;
      }

      const prepared = prepareQuestions(pool, true, shuffleOpts);
      activeQuestions = prepared.slice(0, desiredCount);
    } else {
      activeQuestions = prepareQuestions(pool, shuffleQs, shuffleOpts);
    }

    startQuizSession();
  });

  function startQuizSession() {
    userAnswers = new Array(activeQuestions.length).fill(null);
    currentIndex = 0;
    isSubmitted = false;

    setupScreen.classList.add("hidden");
    resultScreen.classList.add("hidden");
    quizScreen.classList.remove("hidden");
    btnHome.classList.remove("hidden");
    updatePageTitle();

    document.getElementById("badge-mode").textContent =
      quizMode === "exam" ? `Thi thử (${activeQuestions.length} câu)` : `Ôn tập (${activeQuestions.length} câu)`;

    document.querySelectorAll(".practice-only").forEach(el => {
      el.classList.toggle("hidden", quizMode === "exam");
    });

    startTimer();
    renderPalette();
    renderQuestion();
  }

  function startTimer() {
    clearInterval(timerInterval);
    const timerBox = document.getElementById("timer-box");
    timerBox.classList.remove("warning");

    if (quizMode === "exam") {
      secondsRemaining = Math.ceil(activeQuestions.length * 0.75) * 60;
      secondsElapsed = 0;
      timerBox.textContent = formatTime(secondsRemaining);

      timerInterval = setInterval(() => {
        secondsRemaining--;
        secondsElapsed++;
        timerBox.textContent = formatTime(Math.max(0, secondsRemaining));
        if (secondsRemaining <= 60) {
          timerBox.classList.add("warning");
        }
        if (secondsRemaining <= 0) {
          clearInterval(timerInterval);
          alert("Hết giờ làm bài! Hệ thống sẽ tự động nộp bài.");
          submitQuiz();
        }
      }, 1000);
    } else {
      secondsElapsed = 0;
      timerBox.textContent = "00:00";
      timerInterval = setInterval(() => {
        secondsElapsed++;
        timerBox.textContent = formatTime(secondsElapsed);
      }, 1000);
    }
  }

  function formatTime(totalSec) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function renderQuestion() {
    const q = activeQuestions[currentIndex];
    const total = activeQuestions.length;

    document.getElementById("question-progress").textContent = `Câu ${currentIndex + 1} / ${total}`;
    document.getElementById("progress-bar").style.width = `${((currentIndex + 1) / total) * 100}%`;
    document.getElementById("question-source").textContent = `Nguồn: ${q.chapter || ""}`;
    document.getElementById("question-text").textContent = q.question;

    const optionsContainer = document.getElementById("options-container");
    const explanationBox = document.getElementById("explanation-box");
    optionsContainer.innerHTML = "";
    explanationBox.classList.add("hidden");

    const letters = ["A", "B", "C", "D"];
    const userChoice = userAnswers[currentIndex];

    q.displayOptions.forEach((optText, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";
      btn.innerHTML = `<span class="option-prefix">${letters[idx]}.</span><span>${escapeHtml(optText)}</span>`;

      if (quizMode === "practice" && userChoice !== null) {
        btn.disabled = true;
        if (idx === q.displayAnswer) {
          btn.classList.add("correct");
        } else if (idx === userChoice) {
          btn.classList.add("wrong");
        }
      } else if (userChoice === idx) {
        btn.classList.add("selected");
      }

      btn.addEventListener("click", () => handleSelectOption(idx));
      optionsContainer.appendChild(btn);
    });

    if (quizMode === "practice" && userChoice !== null && q.explanation && q.explanation.trim() !== "") {
      explanationBox.textContent = `Giải thích: ${q.explanation}`;
      explanationBox.classList.remove("hidden");
    }

    document.getElementById("btn-prev").disabled = currentIndex === 0;
    document.getElementById("btn-next").disabled = currentIndex === total - 1;

    updatePaletteHighlight();
  }

  function handleSelectOption(optIndex) {
    if (quizMode === "practice" && userAnswers[currentIndex] !== null) return;
    userAnswers[currentIndex] = optIndex;
    renderQuestion();
  }

  function renderPalette() {
    const palette = document.getElementById("question-palette");
    palette.innerHTML = "";
    activeQuestions.forEach((_, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "palette-btn";
      btn.textContent = idx + 1;
      btn.addEventListener("click", () => {
        currentIndex = idx;
        renderQuestion();
      });
      palette.appendChild(btn);
    });
    updatePaletteHighlight();
  }

  function updatePaletteHighlight() {
    const buttons = document.querySelectorAll(".palette-btn");
    let answeredCount = 0;

    buttons.forEach((btn, idx) => {
      btn.className = "palette-btn";
      if (idx === currentIndex) btn.classList.add("current");

      const ans = userAnswers[idx];
      if (ans !== null) {
        answeredCount++;
        if (quizMode === "practice") {
          btn.classList.add(ans === activeQuestions[idx].displayAnswer ? "correct" : "wrong");
        } else {
          btn.classList.add("answered");
        }
      }
    });

    document.getElementById("answered-stat").textContent = `Đã làm: ${answeredCount}/${activeQuestions.length}`;
  }

  document.getElementById("btn-prev").addEventListener("click", () => {
    if (currentIndex > 0) {
      currentIndex--;
      renderQuestion();
    }
  });

  document.getElementById("btn-next").addEventListener("click", () => {
    if (currentIndex < activeQuestions.length - 1) {
      currentIndex++;
      renderQuestion();
    }
  });

  document.getElementById("btn-submit").addEventListener("click", () => {
    const unanswered = userAnswers.filter(a => a === null).length;
    if (unanswered > 0) {
      const ok = confirm(`Bạn còn ${unanswered} câu chưa chọn đáp án. Bạn có chắc muốn nộp bài không?`);
      if (!ok) return;
    }
    submitQuiz();
  });

  function submitQuiz() {
    clearInterval(timerInterval);
    isSubmitted = true;

    let correctCount = 0;
    activeQuestions.forEach((q, idx) => {
      if (userAnswers[idx] === q.displayAnswer) {
        correctCount++;
      }
    });

    const total = activeQuestions.length;
    const score = ((correctCount / total) * 10).toFixed(2);

    quizScreen.classList.add("hidden");
    resultScreen.classList.remove("hidden");
    updatePageTitle();

    document.getElementById("result-score").textContent = score;
    document.getElementById("result-correct").textContent = `${correctCount} / ${total}`;
    document.getElementById("result-time").textContent = formatTime(secondsElapsed);

    const wrongQuestions = activeQuestions.filter((q, idx) => userAnswers[idx] !== q.displayAnswer);
    const btnRetryWrong = document.getElementById("btn-retry-wrong");
    btnRetryWrong.classList.toggle("hidden", wrongQuestions.length === 0);
    btnRetryWrong.textContent = `Ôn lại ${wrongQuestions.length} câu làm sai`;

    renderReviewList("all");
  }

  function renderReviewList(filter) {
    const reviewList = document.getElementById("review-list");
    reviewList.innerHTML = "";
    const letters = ["A", "B", "C", "D"];

    activeQuestions.forEach((q, idx) => {
      const userChoice = userAnswers[idx];
      const isCorrect = userChoice === q.displayAnswer;

      if (filter === "wrong" && isCorrect) return;
      if (filter === "correct" && !isCorrect) return;

      const item = document.createElement("div");
      item.className = `review-item ${isCorrect ? "is-correct" : "is-wrong"}`;

      let optsHtml = "";
      q.displayOptions.forEach((optText, optIdx) => {
        let cls = "review-opt";
        let tag = "";
        if (optIdx === q.displayAnswer) {
          cls += " right";
          tag = " ✓ (Đáp án đúng)";
        } else if (optIdx === userChoice) {
          cls += " user-wrong";
          tag = " ✗ (Bạn chọn)";
        }
        optsHtml += `<div class="${cls}">${letters[optIdx]}. ${escapeHtml(optText)}${tag}</div>`;
      });

      const statusNote = userChoice === null ? `<div style="color:#dc2626;font-size:0.85rem;margin-top:4px;">Bạn chưa trả lời câu này</div>` : "";
      const expNote = q.explanation && q.explanation.trim() !== ""
        ? `<div class="explanation-box" style="margin-top:8px;margin-bottom:0;">Giải thích: ${escapeHtml(q.explanation)}</div>`
        : "";

      item.innerHTML = `
        <div class="review-q">Câu ${idx + 1}: ${escapeHtml(q.question)}</div>
        ${optsHtml}
        ${statusNote}
        ${expNote}
      `;
      reviewList.appendChild(item);
    });
  }

  document.querySelectorAll(".filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      renderReviewList(btn.dataset.filter);
    });
  });

  // Ôn lại các câu làm sai
  document.getElementById("btn-retry-wrong").addEventListener("click", () => {
    const wrongRaw = activeQuestions.filter((q, idx) => userAnswers[idx] !== q.displayAnswer);
    if (wrongRaw.length === 0) return;
    quizMode = "practice";
    activeQuestions = prepareQuestions(wrongRaw, false, false);
    startQuizSession();
  });

  // Làm lại đề mới cùng cấu hình
  document.getElementById("btn-retry-same").addEventListener("click", () => {
    document.getElementById("btn-start").click();
  });

  // Quay về màn hình thiết lập
  function goHome() {
    clearInterval(timerInterval);
    quizScreen.classList.add("hidden");
    resultScreen.classList.add("hidden");
    setupScreen.classList.remove("hidden");
    btnHome.classList.add("hidden");
    updatePageTitle();
  }

  btnHome.addEventListener("click", () => {
    if (!isSubmitted && !quizScreen.classList.contains("hidden")) {
      if (!confirm("Bạn đang làm bài, quay lại sẽ mất tiến trình hiện tại. Tiếp tục?")) return;
    }
    goHome();
  });

  document.getElementById("btn-back-setup").addEventListener("click", goHome);

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Khởi tạo ban đầu
  renderFileList(true);
});