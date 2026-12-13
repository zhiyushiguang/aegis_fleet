class_name DeepEchoMission
extends RefCounted

const SAVE_VERSION := 1
const HOME := Vector3(0, -16, 80)
const MAX_DEPTH := 210.0
const SAMPLE_SECONDS := 22.0
const SITE_NAMES := ["回声花园", "沉没中继站", "黑烟之心"]
const SITE_SUBTITLES := ["A / 生物声纹", "B / 失联记录", "C / 热液样本"]
const SITE_POSITIONS := [Vector3(-190, -64, -260), Vector3(230, -110, -485), Vector3(-125, -166, -750)]
const LOG_ENTRIES := [
	"回声花园的管状生物会把声呐脉冲重新编排成和声。这片海并不寂静，它只是一直在等待合适的频率。",
	"中继站最后的记录停在第 417 天：‘不要关闭监听。’ 消失的前哨仍在用微弱的信标回应母站。",
	"黑烟之心的热液含有发光微生物。它们依靠岩层的热而活，深海拥有自己的星群。"
]
var active := false
var outcome := ""
var failure_reason := ""
var elapsed := 0.0
var battery := 100.0
var oxygen := 100.0
var hull := 100.0
var distance_travelled := 0.0
var sonar_count := 0
var sonar_cooldown := 0.0
var discovered: Array = [false, false, false]
var sampled: Array = [false, false, false]
var sample_progress: Array = [0.0, 0.0, 0.0]
var position := HOME
var last_save_time := 0.0
var collisions := 0
var return_assist := false
var message := ""

func begin() -> void:
	active = true
	outcome = ""
	message = "母站已解缆。沿青色航线下潜，按 F 发出声呐。"

func tick(dt: float, pos: Vector3, propulsion: float, boosting: bool) -> void:
	if not active:
		return
	elapsed += dt
	distance_travelled += position.distance_to(pos)
	position = pos
	sonar_cooldown = maxf(0, sonar_cooldown - dt)
	var drive := clampf(propulsion, 0, 1)
	battery = maxf(0, battery - dt * (0.021 + drive * 0.041 + (0.066 if boosting else 0.0)))
	oxygen = maxf(0, oxygen - dt * 0.066)
	if -pos.y > 190.0:
		hull = maxf(0, hull - (-pos.y - 190.0) * dt * 0.035)
	if battery <= 0:
		fail("主电池耗尽。推进与生命维持离线。")
	elif oxygen <= 0:
		fail("氧气储备耗尽。请在下次航行中提早返航。")
	elif hull <= 0:
		fail("耐压舱失效。请降低碰撞速度并避开极限深度。")

func ping() -> Array:
	if not active or sonar_cooldown > 0 or battery < 0.7:
		return []
	battery -= 0.7
	sonar_count += 1
	sonar_cooldown = 4.5
	var found: Array = []
	for i in range(3):
		if position.distance_to(SITE_POSITIONS[i]) <= 315.0 and not discovered[i]:
			discovered[i] = true
			found.append(i)
	return found

func nearest_site(radius: float = 13.5) -> int:
	var nearest := -1
	var distance := radius
	for i in range(3):
		var d: float = position.distance_to(SITE_POSITIONS[i])
		if d < distance and discovered[i] and not sampled[i]:
			nearest = i
			distance = d
	return nearest

func sample_at(index: int, dt: float, speed: float, held: bool) -> bool:
	if not active or index < 0 or index > 2 or sampled[index]:
		return false
	if not discovered[index] or position.distance_to(SITE_POSITIONS[index]) > 13.5 or speed > 1.9 or not held:
		return false
	battery = maxf(0, battery - dt * 0.028)
	sample_progress[index] = minf(SAMPLE_SECONDS, sample_progress[index] + dt)
	if sample_progress[index] >= SAMPLE_SECONDS:
		sampled[index] = true
		message = SITE_NAMES[index] + " · 数据封存。"
		return true
	return false

func impact(speed: float) -> void:
	if not active or speed < 2.2:
		return
	collisions += 1
	hull = maxf(0, hull - clampf((speed - 1.6) * 3.1, 1.0, 22.0))
	if hull <= 0:
		fail("耐压舱因碰撞失效。接近海床与设施时请减速。")

func completed_count() -> int:
	var count := 0
	for entry in sampled:
		if entry:
			count += 1
	return count

func target_index() -> int:
	for i in range(3):
		if not sampled[i]:
			return i
	return -1

func can_dock() -> bool:
	return active and completed_count() == 3 and position.distance_to(HOME) < 19.0

func dock() -> bool:
	if not can_dock():
		return false
	active = false
	outcome = "success"
	message = "对接完成。欢迎回家，潜航员。"
	return true

func fail(reason: String) -> void:
	active = false
	outcome = "failed"
	failure_reason = reason

func to_dict() -> Dictionary:
	return {"version": SAVE_VERSION, "active": active, "outcome": outcome, "elapsed": elapsed,
		"battery": battery, "oxygen": oxygen, "hull": hull, "distance": distance_travelled,
		"sonar_count": sonar_count, "discovered": discovered, "sampled": sampled,
		"progress": sample_progress, "position": [position.x, position.y, position.z], "collisions": collisions}

func load_dict(data: Dictionary) -> bool:
	if int(data.get("version", 0)) != SAVE_VERSION:
		return false
	for key in ["discovered", "sampled", "progress", "position"]:
		if not (data.get(key) is Array) or data[key].size() != 3:
			return false
	elapsed = clampf(float(data.get("elapsed", 0)), 0, 100000)
	battery = clampf(float(data.get("battery", 100)), 0, 100)
	oxygen = clampf(float(data.get("oxygen", 100)), 0, 100)
	hull = clampf(float(data.get("hull", 100)), 0, 100)
	distance_travelled = maxf(0, float(data.get("distance", 0)))
	sonar_count = maxi(0, int(data.get("sonar_count", 0)))
	collisions = maxi(0, int(data.get("collisions", 0)))
	for i in range(3):
		discovered[i] = bool(data.discovered[i])
		sampled[i] = bool(data.sampled[i])
		sample_progress[i] = clampf(float(data.progress[i]), 0, SAMPLE_SECONDS)
	var p: Array = data.position
	position = Vector3(clampf(float(p[0]), -950, 950), clampf(float(p[1]), -208, -3), clampf(float(p[2]), -1000, 500))
	outcome = str(data.get("outcome", ""))
	active = outcome.is_empty()
	return true

static func run_self_test() -> Array:
	var checks: Array = []
	var m := DeepEchoMission.new()
	m.begin()
	checks.append(["start", m.active and m.completed_count() == 0])
	m.tick(1, HOME, 1, false)
	checks.append(["resource simulation", m.battery < 100 and m.oxygen < 100 and m.hull == 100])
	m.position = SITE_POSITIONS[0] + Vector3(0, 0, 10)
	var found := m.ping()
	checks.append(["sonar discovery and cost", found.has(0) and m.discovered[0] and m.sonar_cooldown > 0])
	checks.append(["sonar cooldown", m.ping().is_empty()])
	m.sample_at(0, 99, 5.0, true)
	checks.append(["sampling rejects speed", not m.sampled[0]])
	m.sample_at(0, 11, 0, false)
	checks.append(["sampling needs held input", is_zero_approx(float(m.sample_progress[0]))])
	m.sample_at(0, 11, 0.5, true)
	checks.append(["sampling requires duration", not m.sampled[0]])
	m.sample_at(0, 11, 0.5, true)
	checks.append(["sample complete", m.sampled[0]])
	for i in range(1, 3):
		m.position = SITE_POSITIONS[i]
		m.sonar_cooldown = 0
		m.ping()
		m.sample_at(i, SAMPLE_SECONDS, 0.0, true)
	checks.append(["three sites", m.completed_count() == 3])
	checks.append(["dock distance gate", not m.dock()])
	m.position = HOME
	checks.append(["return and report", m.dock() and m.outcome == "success"])
	var restored := DeepEchoMission.new()
	checks.append(["save restore", restored.load_dict(m.to_dict()) and restored.completed_count() == 3])
	checks.append(["reject corrupt save", not restored.load_dict({"version": 1})])
	var damage := DeepEchoMission.new()
	damage.begin()
	damage.impact(6)
	checks.append(["collision damages hull", damage.hull < 100])
	damage.tick(20, Vector3(0, -209, 0), 0, false)
	checks.append(["pressure damages hull", damage.hull < 86.36])
	for resource in ["battery", "oxygen", "hull"]:
		var failed := DeepEchoMission.new()
		failed.begin()
		failed.set(resource, 0.0)
		failed.tick(1, HOME, 0, false)
		checks.append([resource + " failure", failed.outcome == "failed" and not failed.active])
	return checks
