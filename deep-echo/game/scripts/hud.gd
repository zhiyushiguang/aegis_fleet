class_name DeepEchoHUD
extends Control

signal action(name: String)
signal touch(name: String, pressed: bool)

const INK := Color("d2eceb")
const DIM := Color("729aab")
const CYAN := Color("63e7cf")
const AMBER := Color("f3c183")
var font: Font
var current_page := "briefing"
var main_ref: Node
var menu_panel: PanelContainer
var menu_body: VBoxContainer
var heading: Label
var menu_title: Label
var intro: Label
var subtitle: Label
var top_buttons: HBoxContainer
var touch_controls: Control
var left_controls: Control
var right_controls: Control
var panel_scroll: ScrollContainer
var page_buttons: Array[Button] = []
var toast := ""
var toast_time := 0.0
var page_content := ""
var page_heading := ""
var last_size := Vector2.ZERO
var is_small := false
var hud_visible := false
var sample_button: Button
var sonar_button: Button
var return_button: Button
var camera_button: Button
var hold_buttons: Dictionary = {}
var finger_actions: Dictionary = {}

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var fallback := SystemFont.new()
	fallback.font_names = PackedStringArray(["Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", "Arial"])
	font = fallback
	if ResourceLoader.exists("res://assets/NotoSansSC.ttf"):
		font = load("res://assets/NotoSansSC.ttf")
	var theme := Theme.new()
	theme.default_font = font
	theme.default_font_size = 15
	var normal := StyleBoxFlat.new()
	normal.bg_color = Color(0.025, 0.105, 0.145, 0.92)
	normal.border_color = Color("2e5663")
	normal.set_border_width_all(1)
	normal.set_corner_radius_all(5)
	normal.content_margin_left = 15
	normal.content_margin_right = 15
	normal.content_margin_top = 11
	normal.content_margin_bottom = 11
	theme.set_stylebox("normal", "Button", normal)
	var hover := normal.duplicate() as StyleBoxFlat
	hover.bg_color = Color("174750")
	hover.border_color = CYAN
	theme.set_stylebox("hover", "Button", hover)
	var pressed := normal.duplicate() as StyleBoxFlat
	pressed.bg_color = Color("20645d")
	theme.set_stylebox("pressed", "Button", pressed)
	theme.set_stylebox("focus", "Button", hover)
	theme.set_color("font_color", "Button", INK)
	theme.set_color("font_hover_color", "Button", Color.WHITE)
	theme.set_color("font_color", "Label", INK)
	self.theme = theme
	_build_menu()
	_build_top_buttons()
	_build_touch()
	resized.connect(_layout)
	_layout()

func _build_menu() -> void:
	heading = Label.new()
	heading.text = "深海回声"
	heading.add_theme_font_size_override("font_size", 66)
	heading.add_theme_color_override("font_color", INK)
	add_child(heading)
	subtitle = Label.new()
	subtitle.text = "D E E P   E C H O  /  N E R E I D   0 7"
	subtitle.add_theme_font_size_override("font_size", 13)
	subtitle.add_theme_color_override("font_color", CYAN)
	add_child(subtitle)
	intro = Label.new()
	intro.text = "向寂静深处，\n听见世界的另一面。"
	intro.add_theme_font_size_override("font_size", 24)
	intro.add_theme_color_override("font_color", Color("adc7cc"))
	add_child(intro)
	menu_panel = PanelContainer.new()
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.018, 0.055, 0.085, 0.96)
	style.border_color = Color("2b5660")
	style.set_border_width_all(1)
	style.set_corner_radius_all(10)
	style.content_margin_left = 27
	style.content_margin_right = 27
	style.content_margin_top = 23
	style.content_margin_bottom = 23
	menu_panel.add_theme_stylebox_override("panel", style)
	add_child(menu_panel)
	panel_scroll = ScrollContainer.new()
	panel_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	menu_panel.add_child(panel_scroll)
	menu_body = VBoxContainer.new()
	menu_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	menu_body.add_theme_constant_override("separation", 11)
	panel_scroll.add_child(menu_body)

func _build_top_buttons() -> void:
	top_buttons = HBoxContainer.new()
	top_buttons.add_theme_constant_override("separation", 5)
	add_child(top_buttons)
	for data in [["图鉴", "logbook"], ["视角", "camera"], ["暂停", "pause"]]:
		var b := _button(data[0], data[1], top_buttons)
		b.custom_minimum_size = Vector2(62, 44)
		b.add_theme_font_size_override("font_size", 13)

func _build_touch() -> void:
	touch_controls = Control.new()
	touch_controls.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(touch_controls)
	left_controls = Control.new()
	left_controls.mouse_filter = Control.MOUSE_FILTER_IGNORE
	touch_controls.add_child(left_controls)
	for data in [["↑", "forward", Vector2(48, 0)], ["←", "left", Vector2(0, 49)], ["↓", "back", Vector2(48, 49)], ["→", "right", Vector2(96, 49)], ["◀", "turn_left", Vector2(0, 0)], ["▶", "turn_right", Vector2(96, 0)]]:
		_hold_button(data[0], data[1], left_controls, data[2], Vector2(44, 44))
	right_controls = Control.new()
	right_controls.mouse_filter = Control.MOUSE_FILTER_IGNORE
	touch_controls.add_child(right_controls)
	_hold_button("上浮", "up", right_controls, Vector2(0, 0), Vector2(62, 44))
	_hold_button("下潜", "down", right_controls, Vector2(68, 0), Vector2(62, 44))
	sonar_button = _button("声呐 F", "sonar", right_controls)
	sonar_button.position = Vector2(0, 50)
	sonar_button.size = Vector2(130, 44)
	sample_button = _hold_button("持续采样 E", "sample", right_controls, Vector2(0, 100), Vector2(130, 44))
	return_button = _button("返航辅助 R", "return", right_controls)
	return_button.position = Vector2(0, 150)
	return_button.size = Vector2(130, 44)

func _hold_button(text: String, id: String, parent: Node, pos: Vector2, dimensions: Vector2) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(maxf(44, dimensions.x), maxf(44, dimensions.y))
	b.position = pos
	b.size = b.custom_minimum_size
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 12)
	parent.add_child(b)
	hold_buttons[b] = id
	b.button_down.connect(func(): touch.emit(id, true))
	b.button_up.connect(func(): touch.emit(id, false))
	return b

func _input(event: InputEvent) -> void:
	# Handle every finger directly; GUI mouse emulation only represents one finger.
	if current_page != "play":
		finger_actions.clear()
		return
	if event is InputEventScreenTouch:
		if event.pressed:
			for button in hold_buttons:
				if button.is_visible_in_tree() and button.get_global_rect().has_point(event.position):
					finger_actions[event.index] = hold_buttons[button]
					touch.emit(hold_buttons[button], true)
					get_viewport().set_input_as_handled()
					return
		elif finger_actions.has(event.index):
			var id: String = finger_actions[event.index]
			finger_actions.erase(event.index)
			if not id in finger_actions.values():
				touch.emit(id, false)
			get_viewport().set_input_as_handled()

func _button(text: String, id: String, parent: Node) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(44, 44)
	b.focus_mode = Control.FOCUS_NONE
	parent.add_child(b)
	b.pressed.connect(func(): action.emit(id))
	return b

func show_page(page: String, data: Dictionary = {}) -> void:
	current_page = page
	menu_panel.visible = page != "play"
	heading.visible = page == "briefing"
	subtitle.visible = page == "briefing"
	intro.visible = page == "briefing"
	hud_visible = page == "play"
	top_buttons.visible = hud_visible
	touch_controls.visible = hud_visible
	for child in menu_body.get_children():
		menu_body.remove_child(child)
		child.queue_free()
	if page == "play":
		_layout()
		return
	match page:
		"briefing":
			_menu_kicker("潜航任务  /  预计 8–12 分钟")
			_menu_title("最后一段回声")
			_text("417 天前，海底前哨失去联络。今晚，三束陌生信号穿过了黑水。驾驶「萤火」潜航器下潜，采集它们的声音，再把数据带回母站。")
			_separator()
			_step("01", "出发与定位", "沿航向下潜，按 F 声呐发现 315 米内信号。")
			_step("02", "近距持续采样", "距信标 13 米内减速，持续按 E 22 秒。")
			_step("03", "返回母站对接", "采齐三份数据，按 R 辅助返航，近距按 E。")
			_separator()
			var start := _button("开始潜航   →", "start", menu_body)
			_accent(start)
			if data.get("has_save", false):
				_button("继续上次航行", "continue", menu_body)
			var row := HBoxContainer.new()
			row.add_theme_constant_override("separation", 8)
			menu_body.add_child(row)
			for pair in [["驾驶设置", "settings"], ["航行手册", "manual"]]:
				var b := _button(pair[0], pair[1], row)
				b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			_text("WASD 推进 · 鼠标观察 · 空格上浮 / Ctrl 下潜\nE 采样 · F 声呐 · V 视角 · Esc 暂停", true)
		"pause":
			_menu_kicker("航行暂停 / 已释放鼠标")
			_menu_title("在黑水中，喘口气。")
			_text("暂停期间不消耗电量或氧气。自动存档在每次采样后更新，也可以手动保存当前位置。")
			_accent(_button("继续潜航", "resume", menu_body))
			_button("保存航行", "save", menu_body)
			_button("驾驶设置", "settings", menu_body)
			_button("航行手册", "manual", menu_body)
			_button("深海图鉴", "logbook", menu_body)
			_button("返回任务简报", "menu", menu_body)
		"settings":
			_menu_kicker("驾驶设置")
			_menu_title("调校你的萤火")
			_text("首次点击、触摸或按键后启用配乐与声音。暂停和离开页面时暂停播放。", true)
			_slider("总音量", "volume", float(data.get("volume", 0.55)), 0, 1, 0.05)
			_slider("音乐音量", "music_volume", float(data.get("music_volume", 0.65)), 0, 1, 0.05)
			_slider("鼠标灵敏度", "sensitivity", float(data.get("sensitivity", 0.65)), 0.2, 1.5, 0.05)
			_button("总声音：" + ("开启" if data.get("sound", true) else "关闭"), "toggle_sound", menu_body)
			_button("音乐：" + ("开启" if data.get("music", true) else "关闭"), "toggle_music", menu_body)
			_button("画面：" + ("标准" if not data.get("low_quality", false) else "轻量"), "toggle_quality", menu_body)
			_button("视角：" + ("追尾" if not data.get("cockpit", false) else "驾驶舱"), "camera", menu_body)
			_text("轻量模式降低分辨率、细节法线和装饰实例数量。触屏右半区域滑动观察；所有驾驶按钮始终可见。", true)
			_accent(_button("返回", "back", menu_body))
		"manual":
			_menu_kicker("航行手册 / 萤火 Mk. IV")
			_menu_title("把深海带回家")
			_text("推进  WASD；方向键前后 / 转向\n观察  鼠标；触屏右上区域滑动\n升降  空格上浮；Ctrl / Q 下潜\n加速  Shift；制动  X\n声呐  F；持续采样 / 对接  E\n视角  V；返航辅助  R；暂停  Esc")
			_separator()
			_text("声呐范围 315 米，冷却 4.5 秒。信标距 13.5 米内可采样，采样时会自动悬停。松开 E 可保留进度。\n\n巡航速度 5.8 米/秒。返航辅助会自动调整航向和深度；任意手动推进会取消辅助。\n\n浅水压力安全，190 米以下持续受损。高速碰撞损伤船体。加速和声呐增加耗电，氧气约支持 25 分钟。\n\n采样自动存档。浏览器清理站点数据会移除本地存档。建议全屏体验，可随时 Esc 暂停。")
			_accent(_button("明白，返回", "back", menu_body))
		"logbook":
			_menu_kicker("深海图鉴 / 航行记录")
			_menu_title("海留下的信笺")
			var samples: Array = data.get("sampled", [false, false, false])
			for i in range(3):
				_step("0" + str(i + 1), DeepEchoMission.SITE_NAMES[i], DeepEchoMission.LOG_ENTRIES[i] if samples[i] else "未解锁 · 抵达信号源并完成采样。")
				_separator()
			_accent(_button("返回航行", "back", menu_body))
		"ending":
			var success: bool = data.get("success", false)
			_menu_kicker("任务报告 / NEREID 07")
			_menu_title("欢迎回家。" if success else "回声尚未结束。")
			_text("三份回声已安全封存。母站重新听见了海底：它们从未真正失联，生命一直在黑暗中回答。" if success else str(data.get("reason", "本次任务中断。")))
			_separator()
			_step("◎", "航行统计", "用时 %s  ·  里程 %.0f 米\n数据 %d/3  ·  声呐 %d 次\n余电 %.0f%%  ·  船体 %.0f%%" % [format_time(float(data.get("elapsed", 0))), float(data.get("distance", 0)), int(data.get("samples", 0)), int(data.get("sonar", 0)), float(data.get("battery", 0)), float(data.get("hull", 0))])
			_accent(_button("再次出航", "start", menu_body))
			if not success and data.get("has_save", false):
				_button("从存档继续", "continue", menu_body)
			_button("查看深海图鉴", "logbook", menu_body)
			_button("返回任务简报", "menu", menu_body)
	_layout()
	queue_redraw()

func _menu_kicker(text: String) -> void:
	var l := _text(text, true)
	l.add_theme_color_override("font_color", CYAN)
	l.add_theme_font_size_override("font_size", 12)

func _menu_title(text: String) -> void:
	var l := _text(text)
	l.add_theme_font_size_override("font_size", 26)

func _text(text: String, muted: bool = false) -> Label:
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.add_theme_font_size_override("font_size", 13 if muted else 15)
	l.add_theme_color_override("font_color", DIM if muted else INK)
	menu_body.add_child(l)
	return l

func _step(number: String, title: String, desc: String) -> void:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 15)
	menu_body.add_child(row)
	var n := Label.new()
	n.text = number
	n.custom_minimum_size.x = 23
	n.add_theme_color_override("font_color", CYAN)
	n.add_theme_font_size_override("font_size", 17)
	row.add_child(n)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.add_theme_constant_override("separation", 4)
	row.add_child(col)
	for text in [title, desc]:
		var l := Label.new()
		l.text = text
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.add_theme_font_size_override("font_size", 14 if text == title else 12)
		l.add_theme_color_override("font_color", INK if text == title else DIM)
		col.add_child(l)

func _separator() -> void:
	var space := HSeparator.new()
	space.modulate = Color("3b626d")
	menu_body.add_child(space)

func _accent(button: Button) -> void:
	var s := StyleBoxFlat.new()
	s.bg_color = Color("a9e3ce")
	s.set_corner_radius_all(5)
	s.content_margin_top = 13
	s.content_margin_bottom = 13
	button.add_theme_stylebox_override("normal", s)
	button.add_theme_color_override("font_color", Color("092c35"))
	button.add_theme_font_size_override("font_size", 16)

func _slider(title: String, id: String, value: float, lo: float, hi: float, step: float) -> void:
	_text(title, true)
	var slider := HSlider.new()
	slider.min_value = lo
	slider.max_value = hi
	slider.step = step
	slider.value = value
	slider.custom_minimum_size.y = 44
	menu_body.add_child(slider)
	slider.value_changed.connect(func(v: float): action.emit(id + ":" + str(v)))

func _layout() -> void:
	if not is_instance_valid(menu_panel):
		return
	is_small = size.x < 740
	var mw := minf(470, size.x - 28)
	var mh := minf(720, size.y - (110 if is_small and current_page == "briefing" else 36))
	menu_panel.position = Vector2((size.x - mw) / 2 if is_small or current_page != "briefing" else size.x - mw - maxf(38, size.x * 0.07), (size.y - mh) / 2 + (35 if is_small and current_page == "briefing" else 0))
	menu_panel.size = Vector2(mw, mh)
	panel_scroll.custom_minimum_size.x = mw - 54
	heading.position = Vector2(25, 12) if is_small else Vector2(size.x * 0.075, size.y * 0.22)
	heading.add_theme_font_size_override("font_size", 32 if is_small else 66)
	subtitle.position = heading.position + Vector2(0, 46 if is_small else 85)
	subtitle.add_theme_font_size_override("font_size", 9 if is_small else 13)
	intro.visible = current_page == "briefing" and not is_small
	intro.position = heading.position + Vector2(4, 142)
	top_buttons.position = Vector2(size.x - 215, 12)
	top_buttons.size = Vector2(196, 44)
	touch_controls.position = Vector2.ZERO
	touch_controls.size = size
	left_controls.position = Vector2(18, size.y - 130)
	right_controls.position = Vector2(size.x - 148, size.y - 224)
	queue_redraw()

func notify(text: String, duration: float = 5.0) -> void:
	toast = text
	toast_time = duration

func _process(dt: float) -> void:
	if toast_time > 0:
		toast_time -= dt
	queue_redraw()

func text_at(text: String, pos: Vector2, color: Color = INK, pixels: int = 14, width: float = -1) -> void:
	draw_string(font, pos, text, HORIZONTAL_ALIGNMENT_LEFT, width, pixels, color)

func panel(rect: Rect2, alpha: float = 0.72) -> void:
	draw_style_box(_panel_style(alpha), rect)

func _panel_style(alpha: float) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = Color(0.015, 0.06, 0.09, alpha)
	s.border_color = Color(0.2, 0.4, 0.44, 0.5)
	s.set_border_width_all(1)
	s.set_corner_radius_all(6)
	return s

func _draw() -> void:
	if font == null:
		return
	var w := size.x
	var h := size.y
	if current_page != "play":
		draw_rect(Rect2(Vector2.ZERO, size), Color(0.0, 0.018, 0.04, 0.3 if current_page == "briefing" else 0.62))
		if not is_small and current_page == "briefing":
			text_at("潜航档案  417 — 03", Vector2(w * 0.075 + 4, h * 0.22 - 24), CYAN, 13)
			text_at("一艘潜航器  /  三束信号  /  整片未知的海", Vector2(w * 0.075 + 4, h * 0.22 + 236), DIM, 13)
			text_at("独立深海探索 · 原创配乐与海底世界", Vector2(w * 0.075 + 4, h - 45), DIM, 12)
		return
	if main_ref == null or main_ref.mission == null:
		return
	var m: DeepEchoMission = main_ref.mission
	var pos: Vector3 = main_ref.ship.position
	var velocity: Vector3 = main_ref.ship.velocity
	text_at("萤火 / 07", Vector2(18, 30), CYAN, 14)
	# Objective status, compact on narrow phones.
	var objective := "返回母站 · 近距 E 对接" if m.completed_count() == 3 else "信号 %d/3 · %s" % [m.completed_count(), DeepEchoMission.SITE_NAMES[m.target_index()]]
	var top_y := 80.0 if is_small else 85.0
	panel(Rect2(18, top_y - 17, minf(305, w - 36), 57), 0.72)
	text_at(objective, Vector2(29, top_y + 4), INK, 13 if is_small else 15)
	var target: Vector3 = main_ref.navigation_target()
	var distance := pos.distance_to(target)
	text_at("目标 %.0f m  ·  目标深度 %.0f m" % [distance, -target.y], Vector2(29, top_y + 25), DIM, 12)
	# Compact physical telemetry along the bottom center area.
	var gauge_y := h - (312 if is_small else 106)
	var gauge_w := minf(320, w - 36)
	var gauge_x := 18.0 if is_small else (w - gauge_w) / 2
	panel(Rect2(gauge_x, gauge_y, gauge_w, 78), 0.85)
	text_at("深度 %03.0f m" % -pos.y, Vector2(gauge_x + 13, gauge_y + 24), INK, 16)
	text_at("%.1f m/s" % velocity.length(), Vector2(gauge_x + gauge_w - 92, gauge_y + 24), CYAN, 14)
	var resources := [["电", m.battery], ["氧", m.oxygen], ["舱", m.hull]]
	for i in range(3):
		var gx := gauge_x + 13 + i * (gauge_w - 26) / 3
		var value: float = resources[i][1]
		var color := AMBER if value < 25 else CYAN
		text_at("%s %.0f%%" % [resources[i][0], value], Vector2(gx, gauge_y + 47), color, 12)
		draw_rect(Rect2(gx, gauge_y + 57, (gauge_w - 44) / 3, 3), Color("21404c"))
		draw_rect(Rect2(gx, gauge_y + 57, (gauge_w - 44) / 3 * value / 100, 3), color)
	# Reticle and heading strip.
	var center := size / 2
	draw_arc(center, 20, 0.2, 1.2, 12, Color(CYAN, 0.45), 1)
	draw_arc(center, 20, 3.34, 4.34, 12, Color(CYAN, 0.45), 1)
	draw_line(center - Vector2(6, 0), center + Vector2(6, 0), Color(CYAN, 0.55))
	draw_line(center - Vector2(0, 6), center + Vector2(0, 6), Color(CYAN, 0.55))
	if not is_small:
		_draw_compass(Vector2(w / 2, 35), main_ref.yaw)
		_draw_radar(Vector2(100, h - 247), m, main_ref.yaw)
		text_at("WASD 推进 / 空格 ↑ / Ctrl ↓ / F 声呐 / E 采样 / R 返航", Vector2(w / 2 - 215, h - 16), DIM, 11)
		text_at(format_time(m.elapsed), Vector2(w - 83, 75), DIM, 13)
	_draw_target(target, distance, center)
	var nearby: int = m.nearest_site()
	var hint := ""
	if m.can_dock():
		hint = "已进入对接口 · 按 E 安全对接"
	elif nearby >= 0:
		var progress: float = m.sample_progress[nearby] / DeepEchoMission.SAMPLE_SECONDS
		hint = "持续按 E 采样 · %.0f%%" % (progress * 100)
		panel(Rect2(center.x - 130, center.y + 52, 260, 43), 0.92)
		draw_rect(Rect2(center.x - 115, center.y + 82, 230, 3), Color("204b54"))
		draw_rect(Rect2(center.x - 115, center.y + 82, 230 * progress, 3), CYAN)
	elif not m.discovered[maxi(0, m.target_index())] and m.completed_count() < 3:
		hint = "按 F 声呐扫描 · 315 米发现范围"
	elif m.return_assist:
		hint = "返航辅助中 · 手动推进可取消"
	if not hint.is_empty():
		text_at(hint, Vector2(center.x - 119, center.y + 73), CYAN, 13)
	if -pos.y > 187:
		text_at("水压警告 · 立即上浮", Vector2(center.x - 82, center.y - 70), AMBER, 15)
	if toast_time > 0:
		var tw := minf(560, w - 32)
		panel(Rect2((w - tw) / 2, 123 if is_small else 105, tw, 40), 0.94)
		text_at(toast, Vector2((w - tw) / 2 + 12, 148 if is_small else 130), AMBER, 12 if is_small else 14)
	sonar_button.text = "声呐 F" if m.sonar_cooldown <= 0 else "声呐 %.1fs" % m.sonar_cooldown
	sample_button.text = "对接 E" if m.can_dock() else "持续采样 E"
	return_button.text = "取消返航 R" if m.return_assist else "返航辅助 R"
	if main_ref.cockpit:
		_draw_cockpit()

func _draw_target(target: Vector3, distance: float, center: Vector2) -> void:
	if main_ref.camera.is_position_behind(target):
		text_at("↶ 目标在身后", Vector2(center.x - 58, center.y - 45), CYAN, 13)
		return
	var p: Vector2 = main_ref.camera.unproject_position(target)
	p.x = clampf(p.x, 34, size.x - 100)
	p.y = clampf(p.y, 174, size.y - 300 if is_small else size.y - 140)
	var color := CYAN
	draw_polyline(PackedVector2Array([p + Vector2(0, -10), p + Vector2(10, 0), p + Vector2(0, 10), p + Vector2(-10, 0), p + Vector2(0, -10)]), color, 1.3, true)
	text_at("%.0f m" % distance, p + Vector2(15, 4), color, 12)

func _draw_compass(center: Vector2, yaw_value: float) -> void:
	var degrees := fposmod(rad_to_deg(-yaw_value), 360)
	for offset in range(-5, 6):
		var x := center.x + offset * 32
		draw_line(Vector2(x, center.y - 4), Vector2(x, center.y + (6 if offset % 2 == 0 else 1)), Color(DIM, 0.65))
	text_at("%03.0f°" % degrees, center + Vector2(-22, 28), CYAN, 13)
	draw_colored_polygon(PackedVector2Array([center + Vector2(-4, -10), center + Vector2(4, -10), center + Vector2(0, -5)]), AMBER)

func _draw_radar(center: Vector2, m: DeepEchoMission, yaw_value: float) -> void:
	draw_circle(center, 65, Color(0.01, 0.07, 0.09, 0.85))
	for r in [22.0, 43.0, 65.0]:
		draw_arc(center, r, 0, TAU, 64, Color(0.23, 0.65, 0.62, 0.3), 1)
	draw_line(center + Vector2(-65, 0), center + Vector2(65, 0), Color(CYAN, 0.15))
	draw_line(center + Vector2(0, -65), center + Vector2(0, 65), Color(CYAN, 0.15))
	for i in range(4):
		var target: Vector3 = DeepEchoMission.HOME if i == 3 else DeepEchoMission.SITE_POSITIONS[i]
		if i != 3 and not m.discovered[i]:
			continue
		var delta := target - m.position
		var p := Vector2(delta.x, delta.z).rotated(yaw_value) * 0.17
		if p.length() > 59:
			p = p.normalized() * 59
		draw_circle(center + p, 3, AMBER if i == 3 else CYAN)
	draw_colored_polygon(PackedVector2Array([center + Vector2(0, -5), center + Vector2(4, 4), center + Vector2(-4, 4)]), INK)
	text_at("SONAR / 315 m", center + Vector2(-48, 83), DIM, 10)

func _draw_cockpit() -> void:
	var w := size.x
	var h := size.y
	var frame := Color("132936")
	draw_line(Vector2(w * 0.16, 0), Vector2(0, h * 0.77), frame, 18, true)
	draw_line(Vector2(w * 0.84, 0), Vector2(w, h * 0.77), frame, 18, true)
	draw_line(Vector2(0, h * 0.79), Vector2(w * 0.2, h), frame, 22, true)
	draw_line(Vector2(w, h * 0.79), Vector2(w * 0.8, h), frame, 22, true)
	# Dashboard stays behind the visible controls on phones.
	draw_rect(Rect2(0, h - 24, w, 24), Color("142c36"))
	for i in range(12):
		draw_rect(Rect2(w * 0.32 + i * w * 0.031, h - 17, w * 0.018, 3), AMBER if i % 3 == 0 else Color("3b706e"))

static func format_time(seconds: float) -> String:
	return "%02d:%02d" % [int(seconds) / 60, int(seconds) % 60]
