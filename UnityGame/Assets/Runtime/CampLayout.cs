using UnityEngine;

namespace NewTrack.UnityPrototype
{
    internal sealed class CampLayout
    {
        private readonly Transform root;
        private readonly Shader shader;
        private readonly Material soil, concrete, wall, roof, accent, metal, wood, glass, asphalt, stripe, leaves, pane;
        public Transform Gate { get; private set; }

        public CampLayout(Transform root)
        {
            this.root = root;
            shader = Shader.Find("Standard");
            if (shader == null) shader = Shader.Find("Unlit/Color");
            soil = Paint("Трава", "#596749");
            concrete = Paint("Бетон", "#90917D");
            wall = Paint("Штукатурка", "#D1BC90");
            roof = Paint("Кровля", "#454E45");
            accent = Paint("Номера и ограждения", "#D39B4D");
            metal = Paint("Сталь", "#4B635C");
            wood = Paint("Доски", "#785B41");
            glass = Paint("Стекло", "#729B9E");
            asphalt = Paint("Асфальт", "#535B5B");
            stripe = Paint("Разметка", "#E0D9B6");
            leaves = Paint("Кроны", "#526E50");
            pane = Paint("Тень окон", "#333E3A");
        }

        public Material Paint(string name, string hex)
        {
            ColorUtility.TryParseHtmlString(hex, out Color color);
            return new Material(shader) { name = name, color = color };
        }

        internal static Vector3 Point(float x, float y, float z) => new Vector3(x, y, z);

        public GameObject Shape(string name, PrimitiveType type, Vector3 position, Vector3 size,
            Material paint, bool solid = true, Transform parent = null)
        {
            GameObject shape = GameObject.CreatePrimitive(type);
            shape.name = name;
            shape.transform.SetParent(parent == null ? root : parent, false);
            shape.transform.localPosition = position;
            shape.transform.localScale = size;
            shape.GetComponent<Renderer>().sharedMaterial = paint;
            if (!solid)
            {
                Collider collider = shape.GetComponent<Collider>();
                collider.enabled = false;
                Object.Destroy(collider);
            }
            return shape;
        }

        private GameObject Box(string name, float x, float y, float z, float w, float h, float d, Material paint, bool solid = true)
        {
            return Shape(name, PrimitiveType.Cube, Point(x, y, z), Point(w, h, d), paint, solid);
        }

        private void Sign(string label, Vector3 position, float size, Color color, float yaw = 0f)
        {
            var sign = new GameObject(label);
            sign.transform.SetParent(root, false);
            sign.transform.localPosition = position;
            sign.transform.localRotation = Quaternion.Euler(0f, yaw, 0f);
            var text = sign.AddComponent<TextMesh>();
            text.text = label;
            text.characterSize = size;
            text.fontSize = 34;
            text.anchor = TextAnchor.MiddleCenter;
            text.alignment = TextAlignment.Center;
            text.color = color;
        }

        public void Build()
        {
            Box("Земля", 5f, -0.29f, 0f, 85f, 0.55f, 54f, soil);
            Box("Плац", 4f, -0.04f, 3f, 23f, 0.10f, 21f, concrete, false);
            Box("Дорога к воротам", 18f, -0.035f, 0f, 12f, 0.11f, 4.8f, concrete, false);
            Box("Тротуар", 29f, 0.08f, 0f, 12f, 0.16f, 4.4f, concrete);
            Box("Улица", 38f, -0.055f, 0f, 12f, 0.12f, 39f, asphalt, false);
            for (int i = -4; i <= 4; i++) Box("Разметка улицы", 39f, 0.017f, i * 4f, 0.13f, 0.018f, 1.8f, stripe, false);
            for (int i = -2; i <= 3; i++)
                Box("Линия строя", 3f + i * 2.2f, 0.022f, 8.6f, 0.13f, 0.016f, 2.8f, stripe, false);

            Barracks();
            Checkpoint();
            Street();

            Box("Стол наряда", 5.2f, 0.49f, 4.2f, 2.1f, 0.96f, 1.1f, wood);
            Box("Жёлтый футляр журнала", 4.88f, 1.01f, 4.1f, 0.65f, 0.10f, 0.46f, accent, false);
            Box("Знак наряда", 5.2f, 1.46f, 4.81f, 1.85f, 0.42f, 0.075f, pane, false);
            Sign("НАРЯД", Point(5.2f, 1.46f, 4.76f), 0.085f, Color.white);
            for (int i = 0; i < 5; i++)
            {
                Tree(-23f + i * 8.8f, 17f);
                Tree(-23f + i * 8.8f, -16f);
            }

            // Limits of the walkable plot also prevent routes around the post's east fence.
            Box("Ограда запад", -27f, 1f, 0f, 0.4f, 2f, 39f, metal);
            Box("Ограда север", 10f, 1f, 19.5f, 74f, 2f, 0.4f, metal);
            Box("Ограда юг", 10f, 1f, -19.5f, 74f, 2f, 0.4f, metal);
            Box("Граница улицы", 47f, 1f, 0f, 0.44f, 2f, 39f, metal);
        }

        private void Barracks()
        {
            Box("Пол казармы", -13f, 0.015f, 6f, 12f, 0.05f, 12f, wood, false);
            Box("Казарма — запад", -19f, 1.65f, 6f, 0.35f, 3.3f, 12f, wall);
            Box("Казарма — восток", -7f, 1.65f, 6f, 0.35f, 3.3f, 12f, wall);
            Box("Казарма — тыл", -13f, 1.65f, 12f, 12f, 3.3f, 0.35f, wall);
            Box("Фасад слева", -17f, 1.65f, 0f, 4f, 3.3f, 0.35f, wall);
            Box("Фасад справа", -9f, 1.65f, 0f, 4f, 3.3f, 0.35f, wall);
            Box("Поперечина над дверью", -13f, 2.91f, 0f, 4f, 0.8f, 0.35f, roof);
            Box("Козырёк", -13f, 3.33f, -0.65f, 12.8f, 0.22f, 1.75f, roof);
            Box("Светлая полоса", -13f, 0.34f, -0.205f, 12.05f, 0.23f, 0.04f, accent, false);
            for (int i = 0; i < 3; i++)
            {
                float x = -17.5f + i * 4.4f;
                Box("Скамья", x, 0.31f, 10.4f, 2.15f, 0.6f, 0.86f, metal);
                Box("Сиденье", x, 0.65f, 10.4f, 2.27f, 0.16f, 0.94f, wood, false);
            }
            foreach (float x in new[] { -17f, -9f })
            {
                Box("Рама окна", x, 1.78f, -0.21f, 2.22f, 1.38f, 0.095f, pane, false);
                Box("Стекло окна", x, 1.78f, -0.275f, 1.97f, 1.13f, 0.04f, glass, false);
                Box("Импост", x, 1.78f, -0.303f, 0.10f, 1.13f, 0.036f, pane, false);
            }
            Sign("КАЗАРМА  /  04", Point(-13f, 2.92f, -0.21f), 0.09f, Color.white);
            Box("Ведро", -16.8f, 0.21f, 5.0f, 0.39f, 0.41f, 0.37f, accent);
        }

        private void Checkpoint()
        {
            Box("Ограда перед улицей север", 22.8f, 1.12f, 11f, 0.40f, 2.24f, 17f, metal);
            Box("Ограда перед улицей юг", 22.8f, 1.12f, -11f, 0.40f, 2.24f, 17f, metal);
            for (int i = 0; i < 2; i++)
                Box("Пилон КПП", 22.8f, 1.65f, i == 0 ? -2.5f : 2.5f, 0.9f, 3.3f, 0.65f, concrete);
            Box("Фриз КПП", 22.8f, 3.15f, 0f, 0.85f, 0.58f, 5.7f, roof);
            Sign("КПП", Point(22.33f, 3.15f, 0f), 0.11f, Color.white, -90f);

            Gate = Box("Закрытая створка", 22.8f, 1.12f, 0f, 0.37f, 2.20f, 4.7f, metal).transform;
            for (int i = 0; i < 7; i++)
                Shape("Панель створки", PrimitiveType.Cube, Point(-0.54f, 0.21f, -0.42f + i * 0.14f),
                    Point(0.14f, 0.19f, 0.09f), accent, false, Gate);
            Box("Будка дежурного", 19f, 1.17f, 4.4f, 2.7f, 2.33f, 2.5f, wall);
            Box("Крыша будки", 19f, 2.42f, 4.4f, 3.04f, 0.22f, 2.88f, roof);
            Box("Окно будки", 19f, 1.59f, 3.11f, 1.53f, 0.66f, 0.09f, glass, false);
        }

        private void Street()
        {
            Box("Киоск", 31f, 1.13f, 5.1f, 4.55f, 2.26f, 2.9f, wall);
            Box("Навес киоска", 31f, 2.34f, 4.88f, 5.12f, 0.23f, 4.0f, accent);
            Box("Витрина киоска", 31f, 1.49f, 3.61f, 2.65f, 0.68f, 0.09f, glass, false);
            Sign("ЧАЙ", Point(31f, 2.21f, 3.57f), 0.095f, Color.white);
            Box("Скамейка улицы", 32.2f, 0.37f, -4.4f, 3.1f, 0.70f, 0.72f, wood);
            Tree(28.8f, -7.0f);
            Tree(33.7f, -8.8f);
            Tree(28f, 7.3f);
        }

        private void Tree(float x, float z)
        {
            Shape("Ствол", PrimitiveType.Cylinder, Point(x, 1.12f, z), Point(0.33f, 1.1f, 0.33f), wood);
            Shape("Крона", PrimitiveType.Sphere, Point(x, 2.63f, z), Point(2.05f, 2.35f, 2.05f), leaves, false);
            Shape("Листва", PrimitiveType.Sphere, Point(x + 0.54f, 2.39f, z - 0.36f), Point(1.33f, 1.58f, 1.47f), soil, false);
        }
    }
}
