// Works out progress numbers for one student in one course.
function computeProgress(course, completedIds) {
  const done = new Set((completedIds || []).map(String));
  let total = 0;
  let completed = 0;

  const modules = (course.modules || []).map((m) => {
    const topics = (m.topics || []).map((t) => ({
      _id: t._id,
      title: t.title,
      done: done.has(String(t._id)),
    }));
    const c = topics.filter((t) => t.done).length;
    total += topics.length;
    completed += c;
    return {
      _id: m._id,
      title: m.title,
      description: m.description,
      topics,
      resources: m.resources || [],
      completed: c,
      total: topics.length,
      percent: topics.length ? Math.round((c / topics.length) * 100) : 0,
    };
  });

  return {
    course: { _id: course._id, title: course.title, icon: course.icon },
    modules,
    completed,
    total,
    percent: total ? Math.round((completed / total) * 100) : 0,
  };
}

function allTopicIds(course) {
  const ids = [];
  (course.modules || []).forEach((m) => (m.topics || []).forEach((t) => ids.push(String(t._id))));
  return ids;
}

module.exports = { computeProgress, allTopicIds };
