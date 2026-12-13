extends Node3D

const Mission = preload("res://scripts/mission.gd")
const World = preload("res://scripts/world.gd")
const HUD = preload("res://scripts/hud.gd")
const Synth = preload("res://scripts/audio.gd")
var mission: DeepEchoMission
var ocean: DeepEchoWorld
var ship: CharacterBody3D
var camera: Camera3D
var ship_visual: Node3D
var hud: DeepEchoHUD
var audio: DeepEchoAudio
var yaw := 0.0
var pitch := -0.13
var camera_yaw := 0.0
var cockpit := false
var page := "briefing"
var back_page := "briefing"
var settings_back := "briefing"
var touch_state: Dictionary = {}
var sensitivity := 0.65
var low_quality := false
var save_cache: Dictionary = {}
var impact_cooldown := 0.0
var auto_save_time := 0.0
var warning_time := 0.0
var message_time := 0.0
var game_time := 0.0
var touch_drag := -1
var route_help_time := 0.0
var save_path := "res://.deep_echo_save.json"
var settings_path := "res://.deep_echo_settings.json"
var initialised := false
var demo_orbit := 0.0
var self_testing := false
var inspect_enabled := false
var inspect_elapsed := 0.0
var application_focused := true
var web_focus_callback: JavaScriptObject

func _ready() -> void:
	# Rule tests intentionally run before building the renderer/world.
	if "--self-test" in OS.get_cmdline_user_args():
		self_testing = true
		var results: Array = Mission.run_self_test()
		var failures := 0
		for check in results:
			print(("PASS " if check[1] else "FAIL ") + check[0])
			if not check[1]:
				failures += 1
		print("DEEP ECHO SELF-TEST: %s (%d/%d)" % ["PASS" if failures == 0 else "FAIL", results.size() - failures, results.size()])
		get_tree().quit(0 if failures == 0 else 1)
		return
	if OS.has_feature("web"):
		save_path = "user://deep_echo_save.json"
		settings_path = "user://deep_echo_settings.json"
		inspect_enabled = bool(JavaScriptBridge.eval("new URLSearchParams(window.location.search).get('inspect') === '1'"))
	elif not OS.has_feature("editor"):
		# Exported PCK resources are read-only; portable builds save beside the EXE.
		var portable_directory := OS.get_executable_path().get_base_dir()
		save_path = portable_directory.path_join(".deep_echo_save.json")
		settings_path = portable_directory.path_join(".deep_echo_settings.json")
	_register_inputs()
	mission = Mission.new()
	ocean = World.new()
	add_child(ocean)
	ship = CharacterBody3D.new()
	ship.name = "Firefly"
	ship.motion_mode = CharacterBody3D.MOTION_MODE_FLOATING
	ship.position = Mission.HOME
	ship.safe_margin = 0.08
	var collision := CollisionShape3D.new()
	var shape := CapsuleShape3D.new()
	shape.radius = 1.05
	shape.height = 3.6
	collision.shape = shape
	collision.rotation.x = PI / 2
	ship.add_child(collision)
	add_child(ship)
	ship_visual = ocean.create_submarine(ship)
	camera = Camera3D.new()
	camera.fov = 72
	camera.near = 0.12
	camera.far = 1100
	camera.position = Mission.HOME + Vector3(13, 7, -18)
	add_child(camera)
	camera.look_at(Mission.HOME)
	camera.current = true
	var canvas := CanvasLayer.new()
	canvas.layer = 5
	add_child(canvas)
	hud = HUD.new()
	hud.main_ref = self
	canvas.add_child(hud)
	hud.action.connect(_on_action)
	hud.touch.connect(_on_touch)
	audio = Synth.new()
	add_child(audio)
	_load_settings()
	_load_save_cache()
	_show_page("briefing")
	initialised = true
	if OS.has_feature("web"):
		_install_web_focus_guard()

func _process(dt: float) -> void:
	if not initialised or not inspect_enabled:
		return
	inspect_elapsed += dt
	if inspect_elapsed >= 0.5:
		inspect_elapsed = 0
		_publish_inspection()

func _publish_inspection() -> void:
	# Opt-in, output-only browser snapshot. No commands or gameplay setters exist.
	var buttons: Array = []
	var labels: Array = []
	_collect_inspect_controls(hud, buttons, labels)
	var holds: Array = []
	for button in hud.hold_buttons:
		if button.is_visible_in_tree():
			var r: Rect2 = button.get_global_rect()
			holds.append({"action": hud.hold_buttons[button], "text": button.text, "rect": [r.position.x, r.position.y, r.size.x, r.size.y]})
	var state := {"page": page, "mission": mission.to_dict(), "camera": "cockpit" if cockpit else "chase",
		"ship": [ship.position.x, ship.position.y, ship.position.z], "speed": ship.velocity.length(),
		"yaw": yaw, "pitch": pitch, "viewport": [hud.size.x, hud.size.y],
		"page_buttons": buttons, "hold_controls": holds, "labels": labels,
		"sound_unlocked": audio.unlocked, "sound_enabled": audio.enabled,
		"music_enabled": audio.music_enabled, "music_volume": audio.music_volume,
		"audio_suspended": audio.suspended, "music_playing": is_instance_valid(audio.music_player) and audio.music_player.playing,
		"music_paused": is_instance_valid(audio.music_player) and audio.music_player.stream_paused}
	var script := "(function(){const s=" + JSON.stringify(state) + ";function f(o){if(o&&typeof o==='object'){Object.values(o).forEach(f);Object.freeze(o)}return o}f(s);Object.defineProperty(window,'DEEP_ECHO_STATE',{configurable:true,get:function(){return s}})})();"
	JavaScriptBridge.eval(script)

func _collect_inspect_controls(node: Node, buttons: Array, labels: Array) -> void:
	if node is Control and not node.is_visible_in_tree():
		return
	if node is Button:
		var r: Rect2 = node.get_global_rect()
		buttons.append({"text": node.text, "rect": [r.position.x, r.position.y, r.size.x, r.size.y], "disabled": node.disabled})
	elif node is Label:
		labels.append(node.text)
	for child in node.get_children():
		_collect_inspect_controls(child, buttons, labels)

func _register_inputs() -> void:
	var bindings := {
		"move_forward": [KEY_W, KEY_UP], "move_back": [KEY_S, KEY_DOWN],
		"move_left": [KEY_A], "move_right": [KEY_D],
		"turn_left": [KEY_LEFT], "turn_right": [KEY_RIGHT],
		"rise": [KEY_SPACE], "dive": [KEY_CTRL, KEY_Q],
		"ping": [KEY_F], "sample": [KEY_E], "boost": [KEY_SHIFT],
		"brake": [KEY_X], "view": [KEY_V], "return_home": [KEY_R], "pause_game": [KEY_ESCAPE]
	}
	for id in bindings:
		if not InputMap.has_action(id):
			InputMap.add_action(id)
		for key in bindings[id]:
			var event := InputEventKey.new()
			event.physical_keycode = key
			InputMap.action_add_event(id, event)

func _input(event: InputEvent) -> void:
	if not initialised:
		return
	if event is InputEventMouseButton and event.pressed or event is InputEventScreenTouch and event.pressed or event is InputEventKey and event.pressed and not event.echo:
		audio.unlock()
	if page != "play":
		return
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		yaw -= event.relative.x * 0.003 * sensitivity
		pitch = clampf(pitch - event.relative.y * 0.0025 * sensitivity, -0.8, 0.65)
	if event is InputEventScreenTouch:
		if event.pressed and event.position.x > get_viewport().get_visible_rect().size.x * 0.4 and event.position.y < get_viewport().get_visible_rect().size.y - 270:
			touch_drag = event.index
		elif not event.pressed and event.index == touch_drag:
			touch_drag = -1
	if event is InputEventScreenDrag and event.index == touch_drag:
		yaw -= event.relative.x * 0.004 * sensitivity
		pitch = clampf(pitch - event.relative.y * 0.003 * sensitivity, -0.8, 0.65)

func _unhandled_input(event: InputEvent) -> void:
	if not initialised:
		return
	if event.is_action_pressed("pause_game"):
		if page == "play":
			_show_page("pause")
		elif page == "pause":
			_resume()
		else:
			_on_action("back")
		get_viewport().set_input_as_handled()
	elif page == "play":
		if event.is_action_pressed("ping"):
			_ping()
		elif event.is_action_pressed("view"):
			_toggle_camera()
		elif event.is_action_pressed("return_home"):
			_toggle_return()
		elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func _pressed(id: String, touch_id: String) -> float:
	return 1.0 if Input.is_action_pressed(id) or touch_state.get(touch_id, false) else 0.0

func _physics_process(dt: float) -> void:
	if not initialised or self_testing:
		return
	game_time += dt
	if page != "play":
		audio.throttle = 0.0
		if page == "briefing":
			demo_orbit += dt * 0.035
			var p := Mission.HOME + Vector3(sin(demo_orbit + 0.6) * 23, 7.0 + sin(demo_orbit * 2) * 2, -cos(demo_orbit + 0.6) * 23)
			camera.position = p
			camera.look_at(Mission.HOME + Vector3(0, -1, 0))
		return
	impact_cooldown = maxf(0, impact_cooldown - dt)
	yaw += (_pressed("turn_left", "turn_left") - _pressed("turn_right", "turn_right")) * dt * 1.1
	var f := _pressed("move_forward", "forward") - _pressed("move_back", "back")
	var strafe := _pressed("move_right", "right") - _pressed("move_left", "left")
	var vertical := _pressed("rise", "up") - _pressed("dive", "down")
	var manual_drive := absf(f) + absf(strafe) + absf(vertical)
	if manual_drive > 0:
		mission.return_assist = false
	var sampling := _pressed("sample", "sample") > 0
	var boost := Input.is_action_pressed("boost") and not sampling
	var desired := Vector3.ZERO
	var basis := Basis(Vector3.UP, yaw)
	if mission.return_assist:
		var offset := Mission.HOME - ship.position
		var safe_y := maxf(Mission.HOME.y, ocean.floor_height(ship.position.x, ship.position.z) + 25)
		if offset.length() < 16:
			mission.return_assist = false
			hud.notify("对接口已在眼前 · 按 E 对接。")
		else:
			var target_yaw := atan2(-offset.x, -offset.z)
			yaw = lerp_angle(yaw, target_yaw, dt * 1.7)
			desired = offset.normalized() * 5.6
			desired.y = clampf((safe_y - ship.position.y) * 0.1, -3.0, 3.0)
	else:
		var direction := basis * Vector3(strafe, 0, -f)
		if direction.length() > 1:
			direction = direction.normalized()
		# Small pitch-to-drive component makes looking down feel like steering a sub.
		desired = direction * (8.4 if boost else 5.8)
		desired.y = vertical * 3.8 + sin(pitch) * maxf(f, 0) * 2.0
	var nearby := mission.nearest_site()
	if sampling and (nearby >= 0 or mission.can_dock()):
		desired = Vector3.ZERO
	var braking := Input.is_action_pressed("brake") or sampling
	ship.velocity = ship.velocity.move_toward(desired, dt * (5.8 if braking else 2.8))
	# A small, navigable current is felt at depth, and vanishes while sampling.
	if not sampling and ship.position.y < -70:
		ship.velocity.x += sin(game_time * 0.15 + ship.position.z * 0.01) * dt * 0.11
	var previous_velocity := ship.velocity
	ship.move_and_slide()
	ship.rotation.y = yaw
	ship_visual.rotation.x = lerpf(ship_visual.rotation.x, pitch * 0.25 + ship.velocity.y * 0.025, dt * 2)
	ship_visual.rotation.z = lerpf(ship_visual.rotation.z, -strafe * 0.08, dt * 2)
	var clearance := ocean.floor_height(ship.position.x, ship.position.z) + 1.35
	if ship.position.y < clearance:
		ship.position.y = clearance
		ship.velocity.y = maxf(0, ship.velocity.y)
	if ship.get_slide_collision_count() > 0 and impact_cooldown <= 0:
		var collision_speed := 0.0
		for i in range(ship.get_slide_collision_count()):
			var normal := ship.get_slide_collision(i).get_normal()
			collision_speed = maxf(collision_speed, absf(previous_velocity.dot(normal)))
		if collision_speed > 2.2:
			mission.impact(collision_speed)
			impact_cooldown = 1.8
			hud.notify("碰撞警告 · 船体 %.0f%%，请减速。" % mission.hull, 3)
	mission.tick(dt, ship.position, clampf(desired.length() / 5.8, 0, 1), boost)
	audio.throttle = ship.velocity.length() / 8.4
	if sampling and mission.can_dock() and ship.velocity.length() < 1.9:
		if mission.dock():
			_finish()
			return
	if mission.sample_at(nearby, dt, ship.velocity.length(), sampling):
		audio.chime()
		_save()
		hud.notify(mission.message + (" 三份已齐，按 R 返航。" if mission.completed_count() == 3 else " 前往下一束回声。"), 7)
	if mission.outcome == "failed":
		_finish()
		return
	auto_save_time += dt
	if auto_save_time > 60:
		auto_save_time = 0
		_save(false)
	warning_time += dt
	if warning_time > 25:
		warning_time = 0
		if mission.oxygen < 35 or mission.battery < 25:
			hud.notify("储备偏低 · 留意余量，按 R 可启动返航辅助。", 6)
	route_help_time += dt
	if route_help_time > 40 and mission.sonar_count == 0:
		route_help_time = 0
		hud.notify("按 F 发出声呐。菱形标记指向信号搜索区。", 6)
	_update_camera(dt)

func _update_camera(dt: float) -> void:
	var basis := Basis(Vector3.UP, yaw)
	var forward := -basis.z
	if cockpit:
		camera.position = ship.position + basis * Vector3(0, 0.35, -2.0)
		var look_direction := Vector3(forward.x * cos(pitch), sin(pitch), forward.z * cos(pitch))
		camera.look_at(camera.position + look_direction * 20, Vector3.UP)
	else:
		var desired_position := ship.position + basis * Vector3(0, 3.8 - pitch * 2.5, 10.5)
		# Clip the camera against both the seafloor and solid station geometry.
		desired_position.y = maxf(desired_position.y, ocean.floor_height(desired_position.x, desired_position.z) + 2)
		var query := PhysicsRayQueryParameters3D.create(ship.position + Vector3.UP, desired_position)
		query.exclude = [ship.get_rid()]
		var result := get_world_3d().direct_space_state.intersect_ray(query)
		if not result.is_empty():
			desired_position = result.position + result.normal * 0.6
		camera.position = camera.position.lerp(desired_position, minf(1, dt * 6))
		camera.look_at(ship.position + forward * 9 + Vector3.UP * (0.5 + pitch * 16), Vector3.UP)

func navigation_target() -> Vector3:
	if mission.completed_count() == 3 or mission.return_assist:
		return Mission.HOME
	return Mission.SITE_POSITIONS[mission.target_index()]

func _ping() -> void:
	if mission.sonar_cooldown > 0:
		return
	var count := mission.sonar_count
	var found := mission.ping()
	if count == mission.sonar_count:
		return
	ocean.spawn_ping(ship.position)
	audio.ping()
	if found.is_empty():
		hud.notify("声呐回波清晰 · 沿菱形航标靠近搜索区。", 3)
	else:
		var names := PackedStringArray()
		for i in found:
			names.append(Mission.SITE_NAMES[i])
		hud.notify("发现信号：" + " / ".join(names), 6)

func _on_touch(id: String, pressed: bool) -> void:
	audio.unlock()
	touch_state[id] = pressed

func _on_action(id: String) -> void:
	audio.unlock()
	if id.begins_with("volume:"):
		audio.volume = float(id.get_slice(":", 1))
		_save_settings()
		return
	if id.begins_with("music_volume:"):
		audio.music_volume = float(id.get_slice(":", 1))
		_save_settings()
		return
	if id.begins_with("sensitivity:"):
		sensitivity = float(id.get_slice(":", 1))
		_save_settings()
		return
	match id:
		"start":
			_new_run()
		"continue":
			_continue_run()
		"resume":
			_resume()
		"pause":
			_show_page("pause")
		"sonar":
			_ping()
		"return":
			_toggle_return()
		"camera":
			_toggle_camera()
			if page == "settings":
				_show_page("settings")
		"settings":
			settings_back = page
			_show_page("settings")
		"logbook", "manual":
			back_page = page
			_show_page(id)
		"back":
			var destination := settings_back if page == "settings" else back_page
			if destination == "play":
				_resume()
			else:
				_show_page(destination)
		"save":
			var stored := _save()
			# The acknowledgement reflects whether the persistent backend accepted it.
			hud.show_page("pause")
			var saved_label := hud._text("✓ 航行已保存，可关闭页面后继续。" if stored else "本地存储不可写，请保持页面打开以继续本次航行。", true)
			saved_label.add_theme_color_override("font_color", HUD.CYAN if stored else HUD.AMBER)
		"menu":
			if mission.active:
				_save(false)
			_show_page("briefing")
		"toggle_sound":
			audio.enabled = not audio.enabled
			_save_settings()
			_show_page("settings")
		"toggle_music":
			audio.music_enabled = not audio.music_enabled
			_save_settings()
			_show_page("settings")
		"toggle_quality":
			low_quality = not low_quality
			_apply_quality()
			_save_settings()
			_show_page("settings")

func _new_run() -> void:
	mission = Mission.new()
	mission.begin()
	ship.position = Mission.HOME
	ship.velocity = Vector3.ZERO
	yaw = 0
	pitch = -0.13
	impact_cooldown = 0
	auto_save_time = 0
	route_help_time = 0
	_resume()
	_save(false)
	hud.notify(mission.message, 7)

func _continue_run() -> void:
	_load_save_cache()
	var restored := Mission.new()
	if restored.load_dict(save_cache) and restored.outcome.is_empty():
		mission = restored
		mission.active = true
		ship.position = mission.position
		ship.velocity = Vector3.ZERO
		yaw = float(save_cache.get("yaw", 0))
		pitch = float(save_cache.get("pitch", -0.13))
		_resume()
		hud.notify("航行记录已恢复。欢迎回来。", 5)
	else:
		_new_run()

func _resume() -> void:
	_show_page("play")
	if not DisplayServer.is_touchscreen_available():
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	_update_camera(1)

func _show_page(next_page: String) -> void:
	page = next_page
	touch_state.clear()
	touch_drag = -1
	if page != "play":
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	var data := {"has_save": _has_save(), "volume": audio.volume, "sensitivity": sensitivity,
		"sound": audio.enabled, "music": audio.music_enabled, "music_volume": audio.music_volume,
		"low_quality": low_quality, "cockpit": cockpit,
		"sampled": mission.sampled, "success": mission.outcome == "success", "reason": mission.failure_reason,
		"elapsed": mission.elapsed, "distance": mission.distance_travelled, "samples": mission.completed_count(),
		"sonar": mission.sonar_count, "battery": mission.battery, "hull": mission.hull}
	hud.show_page(page, data)
	_sync_audio_state()

func _toggle_camera() -> void:
	cockpit = not cockpit
	ship_visual.visible = not cockpit
	_save_settings()

func _toggle_return() -> void:
	mission.return_assist = not mission.return_assist
	if mission.return_assist:
		hud.notify("返航辅助启动 · 自动上浮并返回母站。", 5)

func _finish() -> void:
	ship.velocity = Vector3.ZERO
	audio.chime()
	if mission.outcome == "success":
		# Preserve the final report separately in settings, and keep the last live save.
		_save_settings()
	_show_page("ending")

func _web_read_json(key: String) -> Dictionary:
	var code := "(function(){try{return localStorage.getItem(%s)}catch(_){return null}})()" % JSON.stringify(key)
	var raw: Variant = JavaScriptBridge.eval(code)
	if raw is String:
		var parsed: Variant = JSON.parse_string(raw)
		if parsed is Dictionary:
			return parsed
	return {}

func _web_write_json(key: String, data: Dictionary) -> bool:
	# Small synchronous records avoid deferred Web filesystem flushes on reload.
	var code := "(function(){try{localStorage.setItem(%s,%s);return true}catch(_){return false}})()" % [JSON.stringify(key), JSON.stringify(JSON.stringify(data))]
	return bool(JavaScriptBridge.eval(code))

func _save(show_feedback: bool = true) -> bool:
	if not mission.active:
		return false
	var data := mission.to_dict()
	data["yaw"] = yaw
	data["pitch"] = pitch
	var stored := false
	if OS.has_feature("web"):
		stored = _web_write_json("deep_echo.v1.save", data)
	else:
		var file := FileAccess.open(save_path, FileAccess.WRITE)
		if file:
			file.store_string(JSON.stringify(data))
			file.flush()
			file.close()
			stored = true
	if stored:
		save_cache = data
		if show_feedback:
			hud.notify("航行记录已保存。", 3)
	else:
		hud.notify("本地存储不可写，本次航行仍可继续。", 5)
	return stored

func _load_save_cache() -> void:
	save_cache = _web_read_json("deep_echo.v1.save") if OS.has_feature("web") else {}
	if not save_cache.is_empty():
		return
	# Also accept the original user:// record when upgrading an earlier Web build.
	if FileAccess.file_exists(save_path):
		var file := FileAccess.open(save_path, FileAccess.READ)
		if file:
			var parsed = JSON.parse_string(file.get_as_text())
			if parsed is Dictionary:
				save_cache = parsed

func _has_save() -> bool:
	return not save_cache.is_empty() and str(save_cache.get("outcome", "")).is_empty()

func _save_settings() -> void:
	var data := {"volume": audio.volume, "sound": audio.enabled, "music": audio.music_enabled,
		"music_volume": audio.music_volume, "sensitivity": sensitivity,
		"low_quality": low_quality, "cockpit": cockpit}
	if OS.has_feature("web"):
		_web_write_json("deep_echo.v1.settings", data)
		return
	var file := FileAccess.open(settings_path, FileAccess.WRITE)
	if file:
		file.store_string(JSON.stringify(data))
		file.flush()
		file.close()

func _load_settings() -> void:
	var data: Dictionary = _web_read_json("deep_echo.v1.settings") if OS.has_feature("web") else {}
	if data.is_empty() and FileAccess.file_exists(settings_path):
		var file := FileAccess.open(settings_path, FileAccess.READ)
		if file:
			var parsed: Variant = JSON.parse_string(file.get_as_text())
			if parsed is Dictionary:
				data = parsed
	if not data.is_empty():
		audio.volume = clampf(float(data.get("volume", 0.55)), 0, 1)
		audio.enabled = bool(data.get("sound", true))
		# v1 settings without these keys keep their existing master controls and
		# gain the default score. Mission/save schemas remain unchanged.
		audio.music_enabled = bool(data.get("music", true))
		audio.music_volume = clampf(float(data.get("music_volume", 0.65)), 0, 1)
		sensitivity = clampf(float(data.get("sensitivity", 0.65)), 0.2, 1.5)
		low_quality = bool(data.get("low_quality", false))
		cockpit = bool(data.get("cockpit", false))
	ship_visual.visible = not cockpit
	_apply_quality()

func _apply_quality() -> void:
	get_viewport().scaling_3d_scale = 0.7 if low_quality else 1.0
	get_viewport().msaa_3d = Viewport.MSAA_DISABLED
	ocean.set_low_quality(low_quality)

func _sync_audio_state() -> void:
	# Quiet menus reached during a mission; score resumes at the same position.
	var mission_menu := page in ["pause", "settings", "manual", "logbook"]
	audio.set_suspended(not application_focused or mission_menu)

func _install_web_focus_guard() -> void:
	web_focus_callback = JavaScriptBridge.create_callback(_on_web_focus_changed)
	var window := JavaScriptBridge.get_interface("window")
	window.deepEchoAudioFocus = web_focus_callback
	JavaScriptBridge.eval("""(function(){
		if(window.deepEchoFocusHandler)return;
		window.deepEchoFocusHandler=function(){
			if(window.deepEchoAudioFocus)window.deepEchoAudioFocus(!document.hidden && document.hasFocus());
		};
		document.addEventListener('visibilitychange',window.deepEchoFocusHandler);
		window.addEventListener('blur',window.deepEchoFocusHandler);
		window.addEventListener('focus',window.deepEchoFocusHandler);
		window.deepEchoFocusHandler();
	})()""")

func _on_web_focus_changed(args: Array) -> void:
	if not args.is_empty():
		_set_application_focus(bool(args[0]))

func _set_application_focus(focused: bool) -> void:
	application_focused = focused
	if not focused and page == "play":
		_show_page("pause")
		_save(false)
	_sync_audio_state()

func _notification(what: int) -> void:
	if not initialised:
		return
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		_set_application_focus(false)
	elif what == NOTIFICATION_APPLICATION_FOCUS_IN:
		_set_application_focus(true)
