import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  "https://qupnchemjomloiiqrhbe.supabase.co",
  "YOUR_PUBLIC_ANON_KEY"
);

export default function App() {
  const [session, setSession] = useState(null);
  const [posts, setPosts] = useState([]);
  const [text, setText] = useState("");
  const [image, setImage] = useState(null);
  const [comments, setComments] = useState({});
  const [messages, setMessages] = useState([]);
  const [msgInput, setMsgInput] = useState("");

  // ================= AUTH =================
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_, session) => setSession(session)
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  const login = async () => {
    await supabase.auth.signInWithPassword({
      email: "test@gmail.com",
      password: "123456",
    });
  };

  const register = async () => {
    await supabase.auth.signUp({
      email: "test@gmail.com",
      password: "123456",
    });
    alert("Check your email");
  };

  const logout = async () => {
    await supabase.auth.signOut();
  };

  // ================= LOAD POSTS =================
  const loadPosts = async () => {
    const { data } = await supabase
      .from("posts")
      .select("*")
      .order("created_at", { ascending: false });

    setPosts(data || []);
  };

  useEffect(() => {
    if (session) loadPosts();
  }, [session]);

  // ================= REALTIME POSTS =================
  useEffect(() => {
    const channel = supabase
      .channel("posts-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "posts" },
        () => loadPosts()
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, []);

  // ================= IMAGE UPLOAD =================
  const uploadImage = async (file) => {
    const fileName = Date.now() + "-" + file.name;

    const { error } = await supabase.storage
      .from("media")
      .upload(fileName, file);

    if (error) {
      alert(error.message);
      return null;
    }

    const { data } = supabase.storage
      .from("media")
      .getPublicUrl(fileName);

    return data.publicUrl;
  };

  // ================= CREATE POST =================
  const createPost = async () => {
    if (!text) return;

    let imageUrl = null;
    if (image) imageUrl = await uploadImage(image);

    await supabase.from("posts").insert([
      {
        user_id: session.user.id,
        text,
        image_url: imageUrl,
      },
    ]);

    setText("");
    setImage(null);
  };

  // ================= LIKE =================
  const toggleLike = async (postId) => {
    const { data } = await supabase
      .from("likes")
      .select("id")
      .eq("post_id", postId)
      .eq("user_id", session.user.id);

    if (data.length > 0) {
      await supabase
        .from("likes")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", session.user.id);
    } else {
      await supabase.from("likes").insert([
        { post_id: postId, user_id: session.user.id },
      ]);
    }

    loadPosts();
  };

  // ================= COMMENT =================
  const addComment = async (postId) => {
    if (!comments[postId]) return;

    await supabase.from("comments").insert([
      {
        post_id: postId,
        user_id: session.user.id,
        text: comments[postId],
      },
    ]);

    setComments({ ...comments, [postId]: "" });
  };

  // ================= REALTIME CHAT =================
  useEffect(() => {
    const loadMessages = async () => {
      const { data } = await supabase
        .from("messages")
        .select("*")
        .order("created_at");

      setMessages(data || []);
    };

    loadMessages();

    const channel = supabase
      .channel("chat-room")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          setMessages((prev) => [...prev, payload.new]);
        }
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, []);

  const sendMessage = async () => {
    if (!msgInput) return;

    await supabase.from("messages").insert([
      {
        sender_id: session.user.id,
        text: msgInput,
      },
    ]);

    setMsgInput("");
  };

  // ================= UI =================
  if (!session)
    return (
      <div style={{ padding: 40 }}>
        <h2>Login Required</h2>
        <button onClick={login}>Login</button>
        <button onClick={register}>Register</button>
      </div>
    );

  return (
    <div style={{ padding: 40 }}>
      <h2>Realtime Social App</h2>
      <button onClick={logout}>Logout</button>

      <h3>Create Post</h3>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Write something..."
      />
      <input type="file" onChange={(e) => setImage(e.target.files[0])} />
      <button onClick={createPost}>Post</button>

      <h3>Feed</h3>
      {posts.map((post) => (
        <div key={post.id} style={{ border: "1px solid #ccc", margin: 10, padding: 10 }}>
          <p>{post.text}</p>
          {post.image_url && <img src={post.image_url} width="200" alt="" />}
          <br />
          <button onClick={() => toggleLike(post.id)}>❤️ Like</button>
          <br />
          <input
            placeholder="Comment..."
            value={comments[post.id] || ""}
            onChange={(e) =>
              setComments({ ...comments, [post.id]: e.target.value })
            }
          />
          <button onClick={() => addComment(post.id)}>Add</button>
        </div>
      ))}

      <h3>Realtime Chat</h3>
      <div style={{ border: "1px solid black", height: 200, overflow: "auto" }}>
        {messages.map((m) => (
          <div key={m.id}>{m.text}</div>
        ))}
      </div>
      <input
        value={msgInput}
        onChange={(e) => setMsgInput(e.target.value)}
        placeholder="Type message..."
      />
      <button onClick={sendMessage}>Send</button>
    </div>
  );
}
