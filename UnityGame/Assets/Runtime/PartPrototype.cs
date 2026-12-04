using System;
using System.Collections.Generic;
using UnityEngine;
using static NewTrack.UnityPrototype.CampLayout;

namespace NewTrack.UnityPrototype
{
    [DisallowMultipleComponent]
    public sealed class PartPrototype : MonoBehaviour
    {
        private sealed class Interaction
        {
            public readonly Transform Target;
            public readonly Func<string> Prompt;
            public readonly Action Action;

            public Interaction(Transform target, Func<string> prompt, Action action)
            {
                Target = target;
                Prompt = prompt;
                Action = action;
            }
        }

        private readonly PrototypeRules rules = new PrototypeRules();
        private readonly List<Interaction> interactions = new List<Interaction>();
        private CampActor hero, savely, miron, timur, kirill, nina;
        private Vector3[] savelyRoute, timurRoute;
        private int savelyStep, timurStep;
        private CampLayout world;
        private Camera view;
        private BoutTiming bout;
        private Interaction nearby;
        private float yaw, pitch = 16f, falling, noticeUntil;
        private string notice;
        private bool visitedStreet, cameraPlaced;
        private GUIStyle titleStyle, lineStyle, smallStyle;
        private static readonly Color Ink = new Color(0.06f, 0.095f, 0.085f, 0.90f);
        private static readonly Color Amber = new Color(0.96f, 0.72f, 0.37f);

        private void Awake()
        {
            world = new CampLayout(transform);
            world.Build();
            hero = Actor("Илья", Point(0f, 0f, -6.4f), "#69774A", "#CF8B3F", "#E9B798", true);
            savely = Actor("Савелий", Point(2.4f, 0f, -1.65f), "#6E775C", "#E2C463", "#EAC0A2");
            miron = Actor("Мирон", Point(-13.1f, 0f, 5.2f), "#557B70", "#9FC9A5", "#DFAE90");
            timur = Actor("Тимур", Point(10.2f, 0f, 8.6f), "#896C58", "#E4A36D", "#E4B899");
            kirill = Actor("Кирилл", Point(20.3f, 0f, 1.53f), "#606B87", "#ADBCEB", "#EFBEA1");
            nina = Actor("Нина", Point(31f, 0f, 2.45f), "#906E73", "#E7BC92", "#F1BEA3");
            savelyRoute = new[] { Point(3.2f, 0f, -1.65f), Point(4.5f, 0f, -0.45f), Point(2.4f, 0f, -1.65f) };
            timurRoute = new[] { Point(11.9f, 0f, 8.6f), Point(11.9f, 0f, 11.2f), Point(9.2f, 0f, 11.2f), Point(10.2f, 0f, 8.6f) };

            Add(savely.Root, () => "Савелий · поговорить о наряде", TalkToSavely);
            Add(Marker("Журнал", 5f, 3.2f), () => "Журнал наряда · отметиться", SignRegister);
            Add(miron.Root, MironPrompt, TalkToMiron);
            Add(Marker("Уборка", -16.3f, 5f), () => "Ведро · закончить уборку", CleanBarracks);
            Add(kirill.Root, () => "Кирилл · попросить увольнение", AskForPermit);
            Add(timur.Root, () => "Тимур · поговорить",
                () => Say("Тимур: «У ворот дует. Взял бы блокнот, записал бы, как свистит»."));
            Add(nina.Root, () => "Нина · поговорить у киоска",
                () => Say("Нина: «Чай здесь. Скамейка у дерева, если хочется передохнуть»."));
            SetLighting();
            SetupCamera();
            UpdateCamera(1f);
            SetCursor(true);
            Say("Савелий ждёт у плаца. Подойдите к нему и нажмите E.");
        }

        private CampActor Actor(string name, Vector3 position, string jacket, string trim, string skin, bool lead = false)
        {
            var actor = new CampActor(world, name, position, jacket, trim, skin, lead);
            actor.Root.SetParent(transform, true);
            return actor;
        }

        private Transform Marker(string name, float x, float z)
        {
            var marker = new GameObject(name).transform;
            marker.SetParent(transform, false);
            marker.position = Point(x, 0f, z);
            return marker;
        }

        private void SetLighting()
        {
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(0.68f, 0.73f, 0.69f);
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = new Color(0.60f, 0.67f, 0.62f);
            RenderSettings.fogStartDistance = 35f;
            RenderSettings.fogEndDistance = 74f;
            var sunlight = new GameObject("Вечерний свет").AddComponent<Light>();
            sunlight.transform.SetParent(transform, false);
            sunlight.type = LightType.Directional;
            sunlight.intensity = 1.24f;
            sunlight.color = new Color(1f, 0.91f, 0.72f);
            sunlight.shadows = LightShadows.Soft;
            sunlight.transform.rotation = Quaternion.Euler(43f, -34f, 0f);
        }

        private void SetupCamera()
        {
            var cameraObject = new GameObject("Камера Ильи");
            cameraObject.transform.SetParent(transform, false);
            cameraObject.tag = "MainCamera";
            view = cameraObject.AddComponent<Camera>();
            view.clearFlags = CameraClearFlags.SolidColor;
            view.backgroundColor = RenderSettings.fogColor;
            view.fieldOfView = 60f;
            view.nearClipPlane = 0.18f;
            view.farClipPlane = 115f;
        }

        private void Update()
        {
            if (Input.GetKeyDown(KeyCode.Escape))
            {
                SetCursor(false);
                return;
            }
            if (!Application.isFocused) return;
            if (Cursor.lockState != CursorLockMode.Locked)
            {
                if (Input.GetMouseButtonDown(0)) SetCursor(true);
                return;
            }

            float seconds = Mathf.Min(Time.deltaTime, 0.05f);
            yaw = Mathf.Repeat(yaw + Input.GetAxisRaw("Mouse X") * 2.45f, 360f);
            pitch = Mathf.Clamp(pitch - Input.GetAxisRaw("Mouse Y") * 2.1f, 6f, 38f);
            Vector3 input = Point(Key(KeyCode.D, KeyCode.RightArrow) - Key(KeyCode.A, KeyCode.LeftArrow), 0f,
                Key(KeyCode.W, KeyCode.UpArrow) - Key(KeyCode.S, KeyCode.DownArrow));
            Vector3 direction = Quaternion.Euler(0f, yaw, 0f) * Vector3.ClampMagnitude(input, 1f);
            bool running = bout == null && (Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift));
            float pace = running ? 5.9f : 3.45f;
            Vector3 facing = bout != null && direction.sqrMagnitude < 0.01f
                ? Quaternion.Euler(0f, yaw, 0f) * Vector3.forward : direction;
            hero.Face(facing, 650f, seconds);
            falling = hero.Controller.isGrounded ? -1.4f : falling - 19f * seconds;
            Vector3 before = hero.Root.position;
            hero.Controller.Move((direction * pace + Vector3.up * falling) * seconds);
            float speed = FlatDistance(before, hero.Root.position) / Mathf.Max(0.001f, seconds);
            hero.Pose(seconds, speed, running, bout?.HeroSwing ?? 0f, bout?.HeroFlash ?? 0f);

            Patrol(savely, savelyRoute, ref savelyStep, 1.25f, seconds);
            Patrol(timur, timurRoute, ref timurStep, 1.75f, seconds);
            SlideGate(seconds);

            if (bout != null)
            {
                nearby = null;
                UpdateBout(seconds);
            }
            else
            {
                nearby = FindNearby();
                if (nearby != null && Input.GetKeyDown(KeyCode.E)) nearby.Action();
                if (nearby?.Target == miron.Root && Input.GetKeyDown(KeyCode.F)) StartBout();
            }

            if (rules.HasPermit && !visitedStreet && hero.Root.position.x > 24f)
            {
                visitedStreet = true;
                Say("Увольнение началось. На улице можно подойти к киоску.");
            }
        }

        private static float Key(KeyCode main, KeyCode alternate)
        {
            return Input.GetKey(main) || Input.GetKey(alternate) ? 1f : 0f;
        }

        private void LateUpdate()
        {
            if (view != null) UpdateCamera(Time.deltaTime);
        }

        private void UpdateCamera(float seconds)
        {
            Vector3 pivot = hero.Root.position + Vector3.up * 1.59f;
            Quaternion orbit = Quaternion.Euler(pitch, yaw, 0f);
            Vector3 aim = pivot + orbit * Vector3.right * 0.55f;
            Vector3 offset = orbit * Point(0f, 0f, -4.4f);
            Vector3 position = aim + offset;
            bool obstructed = Physics.SphereCast(aim, 0.20f, offset.normalized, out RaycastHit hit, offset.magnitude,
                Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore);
            if (obstructed) position = aim + offset.normalized * Mathf.Max(0.2f, hit.distance - 0.11f);
            view.transform.position = obstructed || !cameraPlaced
                ? position : Vector3.Lerp(view.transform.position, position, 1f - Mathf.Exp(-seconds * 13f));
            view.transform.rotation = orbit;
            cameraPlaced = true;
        }

        private static void SetCursor(bool locked)
        {
            Cursor.lockState = locked ? CursorLockMode.Locked : CursorLockMode.None;
            Cursor.visible = !locked;
        }

        private void OnDisable() => SetCursor(false);

        private static void Patrol(CampActor actor, Vector3[] route, ref int index, float pace, float seconds)
        {
            Vector3 direction = route[index] - actor.Root.position;
            direction.y = 0f;
            if (direction.sqrMagnitude < 0.055f)
            {
                index = (index + 1) % route.Length;
                return;
            }
            actor.Face(direction, 450f, seconds);
            actor.Controller.Move((direction.normalized * pace + Vector3.down) * seconds);
            actor.Pose(seconds, pace);
        }

        private void SlideGate(float seconds)
        {
            Vector3 position = world.Gate.localPosition;
            position.y = Mathf.MoveTowards(position.y, rules.HasPermit ? 3.95f : 1.12f, seconds * 4f);
            world.Gate.localPosition = position;
        }

        private static float FlatDistance(Vector3 a, Vector3 b)
        {
            Vector3 delta = a - b;
            delta.y = 0f;
            return delta.magnitude;
        }

        private void Add(Transform target, Func<string> prompt, Action action)
        {
            interactions.Add(new Interaction(target, prompt, action));
        }

        private Interaction FindNearby()
        {
            Interaction best = null;
            float limit = 2.6f;
            foreach (Interaction item in interactions)
            {
                float distance = FlatDistance(hero.Root.position, item.Target.position);
                if (distance > limit || Obstructed(item.Target.position)) continue;
                best = item;
                limit = distance;
            }
            return best;
        }

        private bool Obstructed(Vector3 target)
        {
            Vector3 point = Vector3.up * 1.23f;
            return Physics.Linecast(hero.Root.position + point, target + point, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore);
        }

        private void TalkToSavely()
        {
            if (rules.TakeDuty()) Say("Савелий: «Отметься в журнале на столе посреди плаца».");
            else if (rules.DutyStatus == Duty.InProgress) Say("Савелий: «Журнал на столе с жёлтым футляром».");
            else Say("Савелий: «Наряд закрыт. За увольнением иди к Кириллу на КПП».");
        }

        private void SignRegister()
        {
            if (rules.FinishDuty()) Say("Наряд выполнен. Кирилл может открыть КПП.");
            else if (rules.DutyStatus == Duty.Available) Say("Сначала возьмите наряд у Савелия.");
            else Say("В журнале уже есть отметка о наряде.");
        }

        private void AskForPermit()
        {
            switch (rules.RequestPermit())
            {
                case PermitResult.DutyPending:
                    Say("Кирилл: «Увольнение пока не выдам. Сначала закончи наряд на плацу».");
                    break;
                case PermitResult.Granted:
                    Say("Кирилл: «Наряд отмечен. Увольнение разрешено, проходи».");
                    break;
                default:
                    Say("Кирилл: «Створка открыта. На улице справа киоск».");
                    break;
            }
        }

        private string MironPrompt()
        {
            return rules.BoutStatus == Bout.Offered && rules.CleaningStatus == Cleaning.Offered
                ? "Мирон · E согласиться на уборку · F начать стычку" : "Мирон · поговорить";
        }

        private void TalkToMiron()
        {
            miron.Face(hero.Root.position - miron.Root.position, 360f, 1f);
            if (rules.OfferBout()) Say("Мирон: «Надо вымыть пол». E — согласиться, F — начать условную стычку.");
            else if (rules.AcceptCleaning()) Say("Мирон: «Ведро у левой стены. Подойди и нажми E».");
            else if (rules.BoutStatus == Bout.Won) Say("Мирон: «Ладно. Сам домою. Покажешь, что в блокноте?»");
            else if (rules.CleaningStatus == Cleaning.Done) Say("Мирон: «Чисто. Спасибо».");
            else Say("Мирон: «Ведро у левой стены. Пол ещё надо вымыть».");
        }

        private void CleanBarracks()
        {
            if (rules.FinishCleaning()) Say("Пол вымыт. Поручение выполнено.");
            else Say("Ведро пока не нужно.");
        }

        private void StartBout()
        {
            if (!rules.StartBout()) return;
            bout = new BoutTiming();
            Vector3 towardRival = miron.Root.position - hero.Root.position;
            towardRival.y = 0f;
            if (towardRival.sqrMagnitude > 0.0001f)
            {
                hero.Root.rotation = Quaternion.LookRotation(towardRival);
                yaw = hero.Root.eulerAngles.y;
            }
            Say("Держите дистанцию. Пробел — условный выпад.");
        }

        private void UpdateBout(float seconds)
        {
            Vector3 delta = hero.Root.position - miron.Root.position;
            delta.y = 0f;
            float distance = delta.magnitude;
            if (hero.Root.position.z < 0.4f)
            {
                ResolveBout(false);
                return;
            }
            miron.Face(delta, 950f, seconds);
            bool chase = distance > 1.23f && bout.Windup <= 0f && bout.RivalFlash <= 0f;
            miron.Controller.Move((Vector3.down + (chase ? delta.normalized * 2.35f : Vector3.zero)) * seconds);
            distance = FlatDistance(hero.Root.position, miron.Root.position);
            bool faces = Vector3.Dot(hero.Root.forward, -delta.normalized) >= 0.25f;
            bout.Step(seconds, distance, faces, Input.GetKeyDown(KeyCode.Space));
            miron.Pose(seconds, chase ? 2.35f : 0f, false, 0f, bout.RivalFlash, bout.Windup > 0f);
            if (bout.Finished) ResolveBout(bout.HeroWon);
        }

        private void ResolveBout(bool won)
        {
            rules.EndBout(won);
            bout = null;
            miron.Pose(0f, 0f);
            Say(won ? "Победа. Мирон снимает поручение. Уважение +1." : "Поражение. Теперь нужно вымыть пол в казарме.");
        }

        private void Say(string line)
        {
            notice = line;
            noticeUntil = Time.unscaledTime + 7f;
        }

        private string Objective()
        {
            if (rules.DutyStatus == Duty.Available) return "Возьмите наряд у Савелия";
            if (rules.DutyStatus == Duty.InProgress) return "Отметьтесь в журнале на плацу";
            if (!rules.HasPermit) return "Попросите увольнение у Кирилла на КПП";
            if (!visitedStreet) return "Пройдите через открытый КПП";
            return "Улица открыта · можно вернуться в часть";
        }

        private void OnGUI()
        {
            titleStyle ??= new GUIStyle(GUI.skin.label) { fontSize = 22, fontStyle = FontStyle.Bold };
            lineStyle ??= new GUIStyle(GUI.skin.label) { fontSize = 17, wordWrap = true };
            smallStyle ??= new GUIStyle(GUI.skin.label) { fontSize = 14, wordWrap = true };
            Matrix4x4 original = GUI.matrix;
            float scale = Mathf.Clamp(Screen.width / 1240f, 0.68f, 1.25f);
            GUI.matrix = Matrix4x4.Scale(new Vector3(scale, scale, 1f));
            float width = Screen.width / scale;
            float height = Screen.height / scale;
            float column = Mathf.Min(510f, width - 32f);
            Panel(new Rect(16f, 16f, column, 119f));
            GUI.Label(new Rect(30f, 22f, column - 28f, 32f), "Последняя смена", titleStyle);
            GUI.Label(new Rect(30f, 58f, column - 28f, 46f), Objective(), lineStyle);
            string task = rules.CleaningStatus == Cleaning.Required ? "  ·  Уборка обязательна"
                : rules.CleaningStatus == Cleaning.Accepted ? "  ·  Уборка принята" : "";
            GUI.Label(new Rect(30f, 106f, column - 28f, 22f), $"Уважение {rules.Respect}{task}", smallStyle);

            Panel(new Rect(16f, height - 46f, column, 31f));
            GUI.Label(new Rect(26f, height - 42f, column - 14f, 25f),
                "WASD · мышь   Shift · бег   E · действие   Esc · курсор", smallStyle);

            if (Cursor.lockState != CursorLockMode.Locked)
                CenterLine(width, height * 0.48f, "Щёлкните по сцене, чтобы продолжить", lineStyle);
            else if (bout != null)
                CenterLine(width, height * 0.65f,
                    $"Илья {bout.HeroMarks}/3    Мирон {bout.RivalMarks}/3    Пробел · выпад", lineStyle);
            else if (nearby != null)
                CenterLine(width, height * 0.65f, "E   " + nearby.Prompt(), lineStyle);

            if (!string.IsNullOrEmpty(notice) && Time.unscaledTime < noticeUntil)
                CenterLine(width, height - 113f, notice, lineStyle);

            if (bout?.Windup > 0f)
                CenterLine(width, height * 0.55f, "Мирон готовится", titleStyle);

            GUI.matrix = original;
        }

        private static void Panel(Rect rectangle)
        {
            Color previous = GUI.color;
            GUI.color = Ink;
            GUI.DrawTexture(rectangle, Texture2D.whiteTexture);
            GUI.color = Amber;
            GUI.DrawTexture(new Rect(rectangle.x, rectangle.y, 3f, rectangle.height), Texture2D.whiteTexture);
            GUI.color = previous;
        }

        private static void CenterLine(float width, float top, string message, GUIStyle style)
        {
            float lineWidth = Mathf.Min(565f, width - 24f);
            float left = (width - lineWidth) * 0.5f;
            float height = Mathf.Max(35f, style.CalcHeight(new GUIContent(message), lineWidth - 28f) + 10f);
            Panel(new Rect(left, top, lineWidth, height));
            GUI.Label(new Rect(left + 14f, top + 5f, lineWidth - 28f, height - 8f), message, style);
        }
    }
}
